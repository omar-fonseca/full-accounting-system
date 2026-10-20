const loadEnv = require('../config/env');
loadEnv();

const express = require("express");
const cors = require("cors");
const bodyParser = require("body-parser");
const cookieParser = require("cookie-parser");
const authRoutes = require("./routes/authUsuarios");
const salesRoutes = require("./routes/salesRoutes");
const { errorHandler } = require("./middlewares/errorMiddleware");

const app = express();

app.use(cors({
  origin: process.env.FRONTEND_URL || "http://localhost:5173",
  credentials: true,
}));

app.use(bodyParser.json());
app.use(cookieParser());
app.use("/auth", authRoutes);
app.use("/sales", salesRoutes);
app.use(errorHandler);

if (require.main === module) {
  require("./server").startServer();
}

module.exports = { app };
