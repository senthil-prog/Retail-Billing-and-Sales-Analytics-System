const router = require('express').Router();
const { sql, getPool } = require('../db');
const wrap = require('./wrap');

router.get('/', wrap(async (req, res) => {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT c.*, ISNULL(SUM(s.Total),0) AS TotalSpent, COUNT(s.SaleId) AS OrderCount
    FROM Customers c LEFT JOIN Sales s ON s.CustomerId=c.CustomerId
    GROUP BY c.CustomerId,c.Name,c.Phone,c.Email,c.Address,c.CreatedAt
    ORDER BY c.Name`);
  res.json(result.recordset);
}));

router.get('/:id', wrap(async (req, res) => {
  const pool = await getPool();
  const result = await pool.request().input('id', sql.Int, req.params.id)
    .query('SELECT * FROM Customers WHERE CustomerId=@id');
  if (!result.recordset[0]) return res.status(404).json({ error: 'Customer not found' });
  res.json(result.recordset[0]);
}));

router.post('/', wrap(async (req, res) => {
  const { name, phone, email, address } = req.body;
  if (!name) return res.status(400).json({ error: 'name is required' });
  const pool = await getPool();
  const result = await pool.request()
    .input('name', sql.NVarChar, name).input('phone', sql.NVarChar, phone || null)
    .input('email', sql.NVarChar, email || null).input('address', sql.NVarChar, address || null)
    .query(`INSERT INTO Customers (Name,Phone,Email,Address) OUTPUT INSERTED.*
            VALUES (@name,@phone,@email,@address)`);
  res.status(201).json(result.recordset[0]);
}));

router.put('/:id', wrap(async (req, res) => {
  const { name, phone, email, address } = req.body;
  const pool = await getPool();
  const result = await pool.request()
    .input('id', sql.Int, req.params.id).input('name', sql.NVarChar, name)
    .input('phone', sql.NVarChar, phone || null).input('email', sql.NVarChar, email || null)
    .input('address', sql.NVarChar, address || null)
    .query(`UPDATE Customers SET Name=@name,Phone=@phone,Email=@email,Address=@address
            OUTPUT INSERTED.* WHERE CustomerId=@id`);
  if (!result.recordset[0]) return res.status(404).json({ error: 'Customer not found' });
  res.json(result.recordset[0]);
}));

router.delete('/:id', wrap(async (req, res) => {
  const pool = await getPool();
  try {
    const result = await pool.request().input('id', sql.Int, req.params.id)
      .query('DELETE FROM Customers WHERE CustomerId=@id');
    if (!result.rowsAffected[0]) return res.status(404).json({ error: 'Customer not found' });
    res.json({ message: 'Customer deleted' });
  } catch (e) {
    if (e.number === 547) return res.status(409).json({ error: 'Customer has sales and cannot be deleted' });
    throw e;
  }
}));

module.exports = router;
