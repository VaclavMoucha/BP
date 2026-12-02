const loginButton = document.querySelector(".admin-btn");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const errorEl = document.getElementById("login-error");

async function login() {
  const isEn = localStorage.getItem("lang") === "en";
  errorEl.textContent = "";

  try {
    const res = await fetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: usernameInput.value,
        password: passwordInput.value,
      }),
    });

    if (res.status === 429) {
      errorEl.textContent = isEn
        ? "Too many login attempts. Please try again later."
        : "Příliš mnoho pokusů o přihlášení. Zkuste to později.";
      return;
    }

    const data = await res.json();
    if (data.success) {
      window.location.href = "/admin";
    } else {
      errorEl.textContent = isEn
        ? "Invalid username or password"
        : "Špatné jméno nebo heslo";
    }
  } catch (err) {
    console.error("Chyba při přihlašování", err);
    errorEl.textContent = isEn
      ? "Connection error. Please try again."
      : "Chyba spojení se serverem. Zkuste to znovu.";
  }
}

loginButton.addEventListener("click", (e) => {
  e.preventDefault();
  login();
});

[usernameInput, passwordInput].forEach((input) => {
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      login();
    }
  });
});