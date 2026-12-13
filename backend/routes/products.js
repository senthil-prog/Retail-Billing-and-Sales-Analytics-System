const router = require('express').Router();
const { sql, getPool } = require('../db');
const wrap = require('./wrap');

router.get('/', wrap(async (req, res) => {
  const pool = await getPool();
  const q = req.query.search ? `%${req.query.search}%` : null;
  const r = pool.request();
  let query = 'SELECT * FROM Products';
  if (q) { r.input('q', sql.NVarChar, q); query += ' WHERE Name LIKE @q OR Category LIKE @q OR Barcode LIKE @q'; }
  const result = await r.query(query + ' ORDER BY Name');
  res.json(result.recordset);
}));

router.get('/low-stock', wrap(async (req, res) => {
  const pool = await getPool();
  const result = await pool.request().query('SELECT * FROM Products WHERE Stock <= ReorderLevel ORDER BY Stock');
  res.json(result.recordset);
}));

router.get('/:id', wrap(async (req, res) => {
  const pool = await getPool();
  const result = await pool.request().input('id', sql.Int, req.params.id)
    .query('SELECT * FROM Products WHERE ProductId=@id');
  if (!result.recordset[0]) return res.status(404).json({ error: 'Product not found' });
  res.json(result.recordset[0]);
}));

router.post('/', wrap(async (req, res) => {
  const { name, category, barcode, price, costPrice = 0, stock = 0, reorderLevel = 10 } = req.body;
  if (!name || price == null) return res.status(400).json({ error: 'name and price are required' });
  const pool = await getPool();
  const result = await pool.request()
    .input('name', sql.NVarChar, name).input('category', sql.NVarChar, category || null)
    .input('barcode', sql.NVarChar, barcode || null).input('price', sql.Decimal(10, 2), price)
    .input('cost', sql.Decimal(10, 2), costPrice).input('stock', sql.Int, stock)
    .input('reorder', sql.Int, reorderLevel)
    .query(`INSERT INTO Products (Name,Category,Barcode,Price,CostPrice,Stock,ReorderLevel)
            OUTPUT INSERTED.* VALUES (@name,@category,@barcode,@price,@cost,@stock,@reorder)`);
  res.status(201).json(result.recordset[0]);
}));

router.put('/:id', wrap(async (req, res) => {
  const { name, category, barcode, price, costPrice = 0, stock, reorderLevel = 10 } = req.body;
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, req.params.id).input('name', sql.NVarChar, name)
    .input('category', sql.NVarChar, category || null).input('barcode', sql.NVarChar, barcode || null)
    .input('price', sql.Decimal(10, 2), price).input('cost', sql.Decimal(10, 2), costPrice)
    .input('stock', sql.Int, stock).input('reorder', sql.Int, reorderLevel)
    .query(`UPDATE Products SET Name=@name,Category=@category,Barcode=@barcode,Price=@price,
            CostPrice=@cost,Stock=@stock,ReorderLevel=@reorder OUTPUT INSERTED.* WHERE ProductId=@id`);
  if (!result.recordset[0]) return res.status(404).json({ error: 'Product not found' });
  res.json(result.recordset[0]);
}));

router.delete('/:id', wrap(async (req, res) => {
  const pool = await getPool();
  try {
    const result = await pool.request().input('id', sql.Int, req.params.id)
      .query('DELETE FROM Products WHERE ProductId=@id');
    if (!result.rowsAffected[0]) return res.status(404).json({ error: 'Product not found' });
    res.json({ message: 'Product deleted' });
  } catch (e) {
    if (e.number === 547) return res.status(409).json({ error: 'Product is used in past sales and cannot be deleted' });
    throw e;
  }
}));

module.exports = router;
