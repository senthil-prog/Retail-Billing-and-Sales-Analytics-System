const router = require('express').Router();
const { getPool } = require('../db');
const wrap = require('./wrap');

router.get('/summary', wrap(async (req, res) => {
  const pool = await getPool();
  const r = await pool.request().query(`
    SELECT ISNULL(SUM(Total),0) AS totalRevenue, COUNT(*) AS totalOrders,
           ISNULL(AVG(Total),0) AS avgOrderValue,
           (SELECT COUNT(*) FROM Customers) AS totalCustomers,
           (SELECT ISNULL(SUM(si.LineTotal - si.Quantity*p.CostPrice),0)
              FROM SaleItems si JOIN Products p ON p.ProductId=si.ProductId) AS grossProfit
    FROM Sales`);
  res.json(r.recordset[0]);
}));

router.get('/monthly', wrap(async (req, res) => {
  const pool = await getPool();
  const r = await pool.request().query(`
    SELECT FORMAT(SaleDate,'yyyy-MM') AS month, SUM(Total) AS revenue, COUNT(*) AS orders
    FROM Sales GROUP BY FORMAT(SaleDate,'yyyy-MM') ORDER BY month`);
  res.json(r.recordset);
}));

router.get('/daily', wrap(async (req, res) => {
  const pool = await getPool();
  const r = await pool.request().query(`
    SELECT CAST(SaleDate AS DATE) AS day, SUM(Total) AS revenue, COUNT(*) AS orders
    FROM Sales WHERE SaleDate >= DATEADD(DAY,-29,CAST(GETDATE() AS DATE))
    GROUP BY CAST(SaleDate AS DATE) ORDER BY day`);
  res.json(r.recordset);
}));

router.get('/top-products', wrap(async (req, res) => {
  const pool = await getPool();
  const r = await pool.request().query(`
    SELECT TOP 10 p.Name, SUM(si.Quantity) AS unitsSold, SUM(si.LineTotal) AS revenue
    FROM SaleItems si JOIN Products p ON p.ProductId=si.ProductId
    GROUP BY p.Name ORDER BY unitsSold DESC`);
  res.json(r.recordset);
}));

router.get('/by-category', wrap(async (req, res) => {
  const pool = await getPool();
  const r = await pool.request().query(`
    SELECT ISNULL(p.Category,'Other') AS category, SUM(si.LineTotal) AS revenue
    FROM SaleItems si JOIN Products p ON p.ProductId=si.ProductId
    GROUP BY p.Category ORDER BY revenue DESC`);
  res.json(r.recordset);
}));

router.get('/payment-methods', wrap(async (req, res) => {
  const pool = await getPool();
  const r = await pool.request().query(`
    SELECT PaymentMethod AS method, COUNT(*) AS orders, SUM(Total) AS revenue
    FROM Sales GROUP BY PaymentMethod`);
  res.json(r.recordset);
}));

router.get('/top-customers', wrap(async (req, res) => {
  const pool = await getPool();
  const r = await pool.request().query(`
    SELECT TOP 5 c.Name, COUNT(s.SaleId) AS orders, SUM(s.Total) AS totalSpent
    FROM Sales s JOIN Customers c ON c.CustomerId=s.CustomerId
    GROUP BY c.Name ORDER BY totalSpent DESC`);
  res.json(r.recordset);
}));

module.exports = router;
