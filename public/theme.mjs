// Thème clair/sombre et recherche d'écran de la barre latérale (CSP : aucun script en ligne).
const KEY = "jobpilot-theme";
const stored = () => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
document.body.classList.toggle("dark", stored() === "dark");
document.addEventListener("click", (event) => {
  if (!event.target.closest("[data-theme-toggle]")) return;
  const dark = document.body.classList.toggle("dark");
  try {
    localStorage.setItem(KEY, dark ? "dark" : "light");
  } catch {
    // Préférence non mémorisée : le thème reste appliqué pour la page.
  }
});
const plain = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
document.getElementById("screen-search").addEventListener("input", (event) => {
  const query = plain(event.target.value.trim());
  for (const button of document.querySelectorAll("#nav button"))
    button.hidden = !!query && !plain(button.textContent).includes(query);
  for (const title of document.querySelectorAll("#nav .navgroup")) title.hidden = !!query;
});
