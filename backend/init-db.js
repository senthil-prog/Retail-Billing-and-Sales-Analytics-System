// Run once:  npm run setup
require('dotenv').config();
const sql = require('mssql');
const { buildConfig } = require('./db');

const DB = process.env.DB_NAME || 'RetailProDB';

const tables = [
`IF OBJECT_ID('dbo.Products','U') IS NULL
 CREATE TABLE Products (
   ProductId INT IDENTITY(1,1) PRIMARY KEY,
   Name NVARCHAR(150) NOT NULL,
   Category NVARCHAR(100) NULL,
   Barcode NVARCHAR(50) NULL,
   Price DECIMAL(10,2) NOT NULL,
   CostPrice DECIMAL(10,2) NOT NULL DEFAULT 0,
   Stock INT NOT NULL DEFAULT 0,
   ReorderLevel INT NOT NULL DEFAULT 10,
   CreatedAt DATETIME NOT NULL DEFAULT GETDATE()
 )`,
`IF OBJECT_ID('dbo.Customers','U') IS NULL
 CREATE TABLE Customers (
   CustomerId INT IDENTITY(1,1) PRIMARY KEY,
   Name NVARCHAR(150) NOT NULL,
   Phone NVARCHAR(20) NULL,
   Email NVARCHAR(150) NULL,
   Address NVARCHAR(300) NULL,
   CreatedAt DATETIME NOT NULL DEFAULT GETDATE()
 )`,
`IF OBJECT_ID('dbo.Sales','U') IS NULL
 CREATE TABLE Sales (
   SaleId INT IDENTITY(1,1) PRIMARY KEY,
   InvoiceNo NVARCHAR(30) NOT NULL UNIQUE,
   CustomerId INT NULL REFERENCES Customers(CustomerId),
   SaleDate DATETIME NOT NULL DEFAULT GETDATE(),
   Subtotal DECIMAL(12,2) NOT NULL,
   Discount DECIMAL(12,2) NOT NULL DEFAULT 0,
   Tax DECIMAL(12,2) NOT NULL DEFAULT 0,
   Total DECIMAL(12,2) NOT NULL,
   PaymentMethod NVARCHAR(30) NOT NULL DEFAULT 'Cash'
 )`,
`IF OBJECT_ID('dbo.SaleItems','U') IS NULL
 CREATE TABLE SaleItems (
   SaleItemId INT IDENTITY(1,1) PRIMARY KEY,
   SaleId INT NOT NULL REFERENCES Sales(SaleId) ON DELETE CASCADE,
   ProductId INT NOT NULL REFERENCES Products(ProductId),
   Quantity INT NOT NULL,
   UnitPrice DECIMAL(10,2) NOT NULL,
   LineTotal DECIMAL(12,2) NOT NULL
 )`
];

(async () => {
  try {
    const master = await new sql.ConnectionPool(buildConfig('master')).connect();
    await master.request().query(`IF DB_ID('${DB}') IS NULL CREATE DATABASE [${DB}]`);
    await master.close();
    console.log(`Database ${DB} ready`);

    const pool = await new sql.ConnectionPool(buildConfig(DB)).connect();
    for (const t of tables) await pool.request().query(t);
    console.log('Tables ready');

    const { recordset } = await pool.request().query('SELECT COUNT(*) AS c FROM Products');
    if (recordset[0].c === 0) {
      await pool.request().query(`
        INSERT INTO Products (Name, Category, Barcode, Price, CostPrice, Stock, ReorderLevel) VALUES
        ('Basmati Rice 5kg','Grocery','8901001',450,380,50,10),
        ('Sunflower Oil 1L','Grocery','8901002',165,140,40,10),
        ('Sugar 1kg','Grocery','8901003',48,40,8,10),
        ('Milk 500ml','Dairy','8901004',28,24,60,15),
        ('Bath Soap','Personal Care','8901005',35,28,70,20),
        ('Shampoo 180ml','Personal Care','8901006',120,95,5,10),
        ('Notebook A4','Stationery','8901007',60,45,100,20),
        ('Ball Pen (Pack of 10)','Stationery','8901008',80,60,45,10);
        INSERT INTO Customers (Name, Phone, Email, Address) VALUES
        ('Walk-in Customer',NULL,NULL,NULL),
        ('Ravi Kumar','9876543210','ravi@example.com','Mangaluru'),
        ('Anita Shetty','9123456780','anita@example.com','Udupi');`);
      console.log('Sample data inserted');
    }
    await pool.close();
    console.log('Setup complete. Now run: npm start');
  } catch (e) {
    console.error('Setup failed:', e.message);
    process.exit(1);
  }
})();
