const argon2 = require("argon2");
const crypto = require("crypto");
const sessionName = require("../sessionName");

async function login(req, res) {
  try {
    const { username, password } = req.body;
    const validUsername = process.env.ADMIN_USERNAME;
    const validPasswordHash = process.env.ADMIN_PASSWORD_HASH;

    if (
      !validUsername ||
      !validPasswordHash ||
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username ||
      !password
    ) {
      return res.status(401).json({ success: false });
    }

    const userBuf = Buffer.from(username, "utf8");
    const validBuf = Buffer.from(validUsername, "utf8");
    const usernameMatch =
      userBuf.length === validBuf.length &&
      crypto.timingSafeEqual(userBuf, validBuf);

    const passwordMatch = await argon2.verify(validPasswordHash, password);

    if (!usernameMatch || !passwordMatch) {
      return res.status(401).json({ success: false, message: "Neplatné přihlašovací údaje" });
    }

    req.session.regenerate((err) => {
      if (err) {
        return res.status(500).json({ success: false });
      }

      req.session.admin = true;
      res.json({ success: true });
    });
  } catch (error) {
    res.status(500).json({ success: false });
  }
}


function logout(req, res) {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ success: false });
    }

    res.clearCookie(sessionName, {
      path: "/",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    });
    res.json({ success: true });
  });
}

module.exports = { login, logout };