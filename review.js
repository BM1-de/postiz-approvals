(() => {
  const de = (document.documentElement.lang || navigator.language)
    .toLowerCase()
    .startsWith("de");
  const t = (german, english) => (de ? german : english);
  const page = location.pathname;
  const id = /^\/p\/([a-zA-Z0-9_-]{8,100})\/?$/.exec(page)?.[1];
  if (!id || document.querySelector("#review-action")) return;
  const { issued, elapsed } = document.currentScript.dataset;
  const started = (Number(issued) - Number(elapsed)) * 1000;
  if (!Number.isFinite(started)) return;
  const endpoint = "/_approvals/" + id;
  const key = "preview-reviewer-name";
  const action = document.createElement("span");
  action.id = "review-action";
  action.setAttribute("role", "status");
  action.style.cssText = "font:600 14px/1.45 system-ui;overflow-wrap:anywhere";
  const dialog = document.createElement("dialog");
  dialog.lang = t("de", "en");
  dialog.setAttribute("aria-labelledby", "review-title");
  dialog.style.cssText =
    "margin:auto;padding:24px;width:min(410px,92vw);border:0;border-radius:16px;" +
    "color:#18231f;background:white;box-shadow:0 12px 64px #0005;font:15px/1.5 system-ui";
  dialog.innerHTML = `<form>
    <h2 id="review-title" style="font-size:20px;font-weight:650">${t("Beitrag freigeben", "Approve post")}</h2>
    <label style="display:block;margin:16px 0">${t("Ihr Name", "Your name")}
      <input required maxlength="80" autocomplete="name" autofocus
      style="display:block;width:100%;margin-top:5px;border:1px solid #85948c;border-radius:7px;padding:9px;color:#18231f;background:white">
    </label>
    <p>${t("Ich gebe den angezeigten Beitrag zur Veröffentlichung frei. Mein Name und der Zeitpunkt sind über diesen Link sichtbar.", "I approve this version for publication. Anyone with the link can see my name and the approval time.")}</p>
    <p role="alert" style="color:#9e2525"></p>
    <div style="display:flex;flex-wrap:wrap;justify-content:end;align-items:center;gap:14px;margin-top:22px">
      <button type="button">${t("Abbrechen", "Cancel")}</button><button type="submit">${t("Verbindlich freigeben", "Confirm approval")}</button>
    </div></form>`;
  const input = dialog.querySelector("input");
  const error = dialog.querySelector("[role=alert]");
  const confirm = dialog.querySelector("[type=submit]");
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = t("Freigeben", "Approve");
  button.style.cssText = confirm.style.cssText =
    "cursor:pointer;background:#136749;color:white;font-weight:600;padding:10px 15px;border-radius:8px";
  dialog.querySelector("[type=button]").onclick = () => dialog.close();
  button.onclick = () => {
    try {
      input.value = localStorage.getItem(key) || "";
    } catch {}
    error.textContent = "";
    dialog.showModal();
  };
  function render({ approval }) {
    if (!approval) return action.replaceChildren(button);
    const date = new Intl.DateTimeFormat(t("de-DE", "en-GB"), {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(approval.approved));
    action.textContent =
      t("✓ Freigegeben von ", "✓ Approved by ") +
      approval.reviewer +
      " · " +
      date;
  }
  async function init() {
    const result = await fetch(endpoint, { cache: "no-store" });
    if (!result.ok) return;
    const state = await result.json();
    if (state.changed > started || location.pathname !== page) return;
    render(state);
    function attach() {
      if (location.pathname !== page) {
        observer.disconnect();
        dialog.remove();
        action.remove();
        return;
      }
      if (action.isConnected) return;
      const form = document.querySelector(
        'form textarea[name="content"][maxlength="2000"]',
      )?.form;
      const submit = form?.querySelector("button[type=submit]");
      if (!submit) return;
      submit.parentElement.style.flexWrap = "wrap";
      submit.after(action);
      if (!dialog.isConnected) document.body.append(dialog);
    }
    const observer = new MutationObserver(attach);
    observer.observe(document.body, { childList: true, subtree: true });
    attach();
    dialog.querySelector("form").onsubmit = async (event) => {
      event.preventDefault();
      const name = input.value.trim();
      if (!name) {
        error.textContent = t(
          "Bitte geben Sie Ihren Namen ein.",
          "Enter your name.",
        );
        input.focus();
        return;
      }
      if (confirm.disabled || location.pathname !== page) return;
      confirm.disabled = true;
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, revision: state.revision }),
        });
        if ([404, 409].includes(response.status)) {
          dialog.close();
          action.textContent = t(
            "Beitrag geändert. Bitte Seite neu laden und erneut prüfen.",
            "The draft changed. Reload and review it again.",
          );
          return;
        }
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!data.approval) throw Error();
        render(data);
        dialog.close();
        try {
          localStorage.setItem(key, name);
        } catch {}
      } catch {
        error.textContent = t(
          "Freigabe nicht bestätigt. Bitte Seite neu laden.",
          "Approval could not be confirmed. Reload to check the status.",
        );
      } finally {
        confirm.disabled = false;
      }
    };
  }
  init().catch(() => {
    const de = (document.documentElement.lang || navigator.language)
      .toLowerCase()
      .startsWith("de");
    const t = (german, english) => (de ? german : english);
  });
})();
