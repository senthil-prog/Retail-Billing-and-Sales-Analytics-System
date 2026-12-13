const router = require('express').Router();
const { getPool } = require('../db');
const wrap = require('./wrap');

router.get('/', wrap(async (req, res) => {
  const pool = await getPool();
  const stats = await pool.request().query(`
    SELECT
      (SELECT ISNULL(SUM(Total),0) FROM Sales WHERE CAST(SaleDate AS DATE)=CAST(GETDATE() AS DATE)) AS todayRevenue,
      (SELECT COUNT(*) FROM Sales WHERE CAST(SaleDate AS DATE)=CAST(GETDATE() AS DATE)) AS totalOrders,
      (SELECT COUNT(*) FROM Products) AS totalProducts,
      (SELECT COUNT(*) FROM Products WHERE Stock <= ReorderLevel) AS lowStockItems`);
  const recent = await pool.request().query(`
    SELECT TOP 5 s.InvoiceNo, ISNULL(c.Name,'Walk-in Customer') AS CustomerName, s.SaleDate, s.Total
    FROM Sales s LEFT JOIN Customers c ON c.CustomerId=s.CustomerId ORDER BY s.SaleDate DESC`);
  const monthly = await pool.request().query(`
    SELECT FORMAT(SaleDate,'yyyy-MM') AS month, SUM(Total) AS revenue, COUNT(*) AS orders
    FROM Sales WHERE SaleDate >= DATEADD(MONTH,-11,DATEFROMPARTS(YEAR(GETDATE()),MONTH(GETDATE()),1))
    GROUP BY FORMAT(SaleDate,'yyyy-MM') ORDER BY month`);
  res.json({ ...stats.recordset[0], recentTransactions: recent.recordset, monthlySales: monthly.recordset });
}));

module.exports = router;
