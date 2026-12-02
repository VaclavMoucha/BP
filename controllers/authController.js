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

    const usernameMatch =
      username.length === validUsername.length &&
      crypto.timingSafeEqual(Buffer.from(username), Buffer.from(validUsername));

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

    res.clearCookie(sessionName);
    res.json({ success: true });
  });
}

module.exports = { login, logout };