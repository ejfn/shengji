import { getCurrentLanguage, t } from "../locales";

export function renderStartScreen(hasSavedGame: boolean): string {
  const lang = getCurrentLanguage();
  const fanSrc = `${import.meta.env.BASE_URL}art/start-fan.png`;
  return `<section class="start-screen">
    <div class="start-panel">
      <div class="start-fan" aria-hidden="true">
        <img src="${fanSrc}" alt="" />
      </div>
      <h1>${t("appTitle")}</h1>
      <div class="start-board">
        <div class="start-actions">
          <button type="button" class="btn primary" data-action="new-game">${t("start.newGame")}</button>
          <button type="button" class="btn load" data-action="load-game" ${
            hasSavedGame ? "" : "disabled"
          }>${t("start.loadGame")}</button>
        </div>
      </div>
      <div class="start-lang lang-switch" role="group" aria-label="${t("menu.language")}">
        <button type="button" class="lang-option ${lang === "zh" ? "active" : ""}" data-action="set-language" data-lang="zh" aria-pressed="${lang === "zh" ? "true" : "false"}">${t("language.chinese")}</button>
        <button type="button" class="lang-option ${lang === "en" ? "active" : ""}" data-action="set-language" data-lang="en" aria-pressed="${lang === "en" ? "true" : "false"}">${t("language.english")}</button>
      </div>
    </div>
  </section>`;
}
