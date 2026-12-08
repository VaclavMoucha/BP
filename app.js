/**
 * @file app.js
 * @description Hlavní soubor aplikace, který nastavuje middleware a směruje požadavky na různé routery.
 * @requires express
 * @requires path
 * @requires helmet
 * @requires express-session
 * @requires connect-mongo
 * @requires mongoose
 * @requires compression
 * @requires ./sessionName
 * @requires ./routes/articleRoutes
 * @requires ./routes/authRoutes
 * @requires ./routes/imageRoutes
 * @requires ./routes/batteryTestRoutes
 * @requires ./routes/pagesRoutes
 *
 * pagesRouter musí být přidán na konec, aby se zabránilo konfliktům s ostatními routami.
 */
const express = require("express");
const path = require("path");
const helmet = require("helmet");
const session = require("express-session");
const { MongoStore } = require("connect-mongo");
const mongoose = require("mongoose");
const compression = require("compression");
const multer = require("multer");
const sessionName = require("./sessionName");
const articlesRouter = require("./routes/articleRoutes");
const authRouter = require("./routes/authRoutes");
const imagesRouter = require("./routes/imageRoutes");
const batteryRoutes = require("./routes/batteryTestRoutes");
const pagesRouter = require("./routes/pagesRoutes");

const isDev = process.env.NODE_ENV !== "production";
const app = express();

app.set("trust proxy", 1);

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB připojeno"))
  .catch((err) => console.error(err));

app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        "frame-src": ["'self'", "https://www.google.com"],
        "upgrade-insecure-requests": isDev ? null : [],
      },
    },
    hsts: isDev ? false : undefined,
  }),
);
app.use(compression());
app.use(express.json());
app.use(express.static(path.join(__dirname, "res")));

if (!process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET není nastaven");
}

app.use(
  session({
    name: sessionName,
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: process.env.MONGO_URI,
      collectionName: "sessions",
      ttl: 60 * 60 * 2,
      autoRemove: "native",
    }),
    cookie: {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 1000 * 60 * 60 * 2,
    },
  }),
);

function checkOrigin(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const origin = req.get("origin");
  try {
    if (origin && new URL(origin).host === req.get("host")) return next();
  } catch {
    
  }
  return res.status(403).json({ error: "Neplatný původ požadavku" });
}

app.use(checkOrigin);

app.use("/api/battery-tests", batteryRoutes);
app.use("/api/articles", articlesRouter);
app.use("/api", authRouter);
app.use("/api/images", imagesRouter);
app.use("/", pagesRouter);

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ error: "Soubor je příliš velký." });
    }
    if (err.code === "LIMIT_FILE_COUNT") {
      return res.status(400).json({ error: "Příliš mnoho souborů najednou." });
    }
    return res.status(400).json({ error: "Chyba při nahrávání souboru." });
  }
  console.error(err);
  if (res.headersSent) return next(err);
  if (req.path.startsWith("/api/")) {
    return res.status(500).json({ error: "Chyba serveru" });
  }
  return res.status(500).send("Chyba serveru");
});

module.exports = app;