# RetailPro - Retail Billing and Sales Analytics System
Node.js + Express + SQL Server + HTML/CSS/JS

## How to run
1. Install Node.js and SQL Server Express
2. cd backend
3. npm install
4. Create backend/.env (copy from below)
5. npm run setup   (creates database, tables and sample data)
6. npm start       (opens http://localhost:3000)

## .env
PORT=3000
DB_SERVER=localhost
DB_PORT=1433
DB_USER=sa
DB_PASSWORD=your_password
DB_NAME=RetailProDB
TAX_RATE=0.18

## Features
Dashboard, Billing/POS, Products, Customers, Sales History, Analytics