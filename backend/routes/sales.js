const router = require('express').Router();
const { sql, getPool } = require('../db');
const wrap = require('./wrap');

const TAX_RATE = parseFloat(process.env.TAX_RATE || '0.18');

// Create a bill.  Body:
// { customerId: 1 (optional), paymentMethod: "Cash", discount: 0,
//   items: [ { productId: 1, quantity: 2 }, ... ] }
router.post('/', wrap(async (req, res) => {
  const { customerId = null, paymentMethod = 'Cash', discount = 0, items } = req.body;
  if (!Array.isArray(items) || items.length === 0)
    return res.status(400).json({ error: 'Cart is empty' });

  const pool = await getPool();
  const tx = new sql.Transaction(pool);
  await tx.begin();
  try {
    let subtotal = 0;
    const lines = [];

    for (const it of items) {
      const qty = parseInt(it.quantity, 10);
      if (!qty || qty <= 0) throw Object.assign(new Error('Invalid quantity'), { status: 400 });
      const p = await new sql.Request(tx).input('id', sql.Int, it.productId)
        .query('SELECT ProductId,Name,Price,Stock FROM Products WITH (UPDLOCK,ROWLOCK) WHERE ProductId=@id');
      const prod = p.recordset[0];
      if (!prod) throw Object.assign(new Error(`Product ${it.productId} not found`), { status: 404 });
      if (prod.Stock < qty)
        throw Object.assign(new Error(`Not enough stock for ${prod.Name} (available: ${prod.Stock})`), { status: 400 });
      const lineTotal = prod.Price * qty;
      subtotal += lineTotal;
      lines.push({ productId: prod.ProductId, qty, price: prod.Price, lineTotal });
    }

    const disc = Math.min(parseFloat(discount) || 0, subtotal);
    const tax = +((subtotal - disc) * TAX_RATE).toFixed(2);
    const total = +(subtotal - disc + tax).toFixed(2);
    const invoiceNo = 'INV' + Date.now();

    const sale = await new sql.Request(tx)
      .input('inv', sql.NVarChar, invoiceNo).input('cust', sql.Int, customerId)
      .input('sub', sql.Decimal(12, 2), subtotal).input('disc', sql.Decimal(12, 2), disc)
      .input('tax', sql.Decimal(12, 2), tax).input('total', sql.Decimal(12, 2), total)
      .input('pay', sql.NVarChar, paymentMethod)
      .query(`INSERT INTO Sales (InvoiceNo,CustomerId,Subtotal,Discount,Tax,Total,PaymentMethod)
              OUTPUT INSERTED.* VALUES (@inv,@cust,@sub,@disc,@tax,@total,@pay)`);
    const saleId = sale.recordset[0].SaleId;

    for (const l of lines) {
      await new sql.Request(tx)
        .input('sid', sql.Int, saleId).input('pid', sql.Int, l.productId)
        .input('qty', sql.Int, l.qty).input('price', sql.Decimal(10, 2), l.price)
        .input('lt', sql.Decimal(12, 2), l.lineTotal)
        .query(`INSERT INTO SaleItems (SaleId,ProductId,Quantity,UnitPrice,LineTotal)
                VALUES (@sid,@pid,@qty,@price,@lt);
                UPDATE Products SET Stock = Stock - @qty WHERE ProductId=@pid;`);
    }

    await tx.commit();
    res.status(201).json({ message: 'Sale completed', sale: sale.recordset[0] });
  } catch (e) {
    await tx.rollback();
    throw e;
  }
}));

// Sales history (optional ?from=2026-12-01&to=2026-12-31&search=INV)
router.get('/', wrap(async (req, res) => {
  const pool = await getPool();
  const r = pool.request();
  let where = 'WHERE 1=1';
  if (req.query.from) { r.input('from', sql.Date, req.query.from); where += ' AND CAST(s.SaleDate AS DATE) >= @from'; }
  if (req.query.to) { r.input('to', sql.Date, req.query.to); where += ' AND CAST(s.SaleDate AS DATE) <= @to'; }
  if (req.query.search) {
    r.input('q', sql.NVarChar, `%${req.query.search}%`);
    where += ' AND (s.InvoiceNo LIKE @q OR c.Name LIKE @q)';
  }
  const result = await r.query(`
    SELECT s.*, ISNULL(c.Name,'Walk-in Customer') AS CustomerName
    FROM Sales s LEFT JOIN Customers c ON c.CustomerId=s.CustomerId
    ${where} ORDER BY s.SaleDate DESC`);
  res.json(result.recordset);
}));

// Single invoice with items (for printing)
router.get('/:id', wrap(async (req, res) => {
  const pool = await getPool();
  const sale = await pool.request().input('id', sql.Int, req.params.id).query(`
    SELECT s.*, ISNULL(c.Name,'Walk-in Customer') AS CustomerName, c.Phone
    FROM Sales s LEFT JOIN Customers c ON c.CustomerId=s.CustomerId WHERE s.SaleId=@id`);
  if (!sale.recordset[0]) return res.status(404).json({ error: 'Sale not found' });
  const items = await pool.request().input('id', sql.Int, req.params.id).query(`
    SELECT si.*, p.Name AS ProductName FROM SaleItems si
    JOIN Products p ON p.ProductId=si.ProductId WHERE si.SaleId=@id`);
  res.json({ ...sale.recordset[0], items: items.recordset });
}));

module.exports = router;
