(() => {
  const de = (document.documentElement.lang || navigator.language)
    .toLowerCase()
    .startsWith("de");
  const t = (german, english) => (de ? german : english);
  if (window.postizApprovalSettings) return;
  window.postizApprovalSettings = true;
  const url = "/_approvals/settings";
  const headers = {
    "X-Review-Settings": "1",
    "Content-Type": "application/json",
  };
  const labels = ["Edit group name", "Gruppennamen bearbeiten"];
  async function mount(input) {
    const block = input.parentElement.closest("div");
    let parent = block,
      save;
    for (let i = 0; i < 6 && parent; i++, parent = parent.parentElement) {
      save = [...parent.querySelectorAll("button")].find((x) =>
        /^(save|speichern)$/i.test(x.textContent.trim()),
      );
      if (save) break;
    }
    if (!save) return;
    input.dataset.approvals = "loading";
    const original = input.value;
    const panel = document.createElement("section");
    panel.lang = t("de", "en");
    panel.className = "pa-panel";
    panel.innerHTML = `<style>
  .pa-panel{margin-top:16px;border-top:1px solid #8886;padding-top:14px;font-size:14px;line-height:1.45;max-height:52vh;overflow:auto;overscroll-behavior:contain}
  .pa-panel h3{font-size:15px;font-weight:650;margin-bottom:8px}
  .pa-panel label{display:flex;align-items:center;gap:8px;margin:9px 0}
  .pa-panel input{accent-color:#7449dc;appearance:auto;width:16px;height:16px;flex-shrink:0}
  .pa-panel textarea{border:1px solid #8889;border-radius:6px;display:block;padding:7px;width:100%;font-size:14px;background:transparent;color:inherit;resize:vertical}
  .pa-panel small{display:block;font-size:12px;opacity:.8;margin:5px 0}
  .pa-panel [role=alert]{color:#e77b51;font-weight:600}
  </style><h3>${t("Beitragsfreigabe", "Client approval")}</h3><div role="status">${t("Einstellungen werden geladen …", "Loading settings\u2026")}</div>`;
    save.before(panel);
    const modal = input.closest(".whitespace-pre-line")?.parentElement;
    if (modal) modal.style.maxWidth = "min(600px,95vw)";
    let group,
      pending = false,
      pass = false;
    const status = panel.querySelector("[role=status]");
    function fail(message) {
      status.setAttribute("role", "alert");
      status.textContent = message;
    }
    try {
      const r = await fetch(url, { headers, cache: "no-store" });
      if (r.status === 403) {
        status.textContent = t(
          "Nur Administratoren können die Einstellungen bearbeiten.",
          "Only administrators can change these settings.",
        );
        return;
      }
      if (!r.ok) throw Error();
      const matches = (await r.json()).filter(
        (g) => g.name.trim() === original.trim(),
      );
      if (matches.length !== 1) {
        fail(
          t(
            "Gruppe nicht eindeutig. Bitte Gruppennamen prüfen.",
            "Cannot identify this group. Check for duplicate names.",
          ),
        );
        return;
      }
      group = matches[0];
    } catch {
      fail(
        t(
          "Einstellungen konnten nicht geladen werden. Bitte erneut öffnen.",
          "Settings unavailable. Reopen this dialog to try again.",
        ),
      );
      return;
    }
    status.textContent = "";
    const boxes = {};
    function check(k, label) {
      const el = document.createElement("label"),
        box = document.createElement("input");
      box.type = "checkbox";
      box.checked = !!group[k];
      boxes[k] = box;
      el.append(box, label);
      panel.append(el);
    }
    check(
      "enabled",
      t("Freigabefunktion aktivieren", "Enable client approvals"),
    );
    check(
      "required",
      t(
        "Freigabe vor Veröffentlichung erforderlich",
        "Require approval before scheduling",
      ),
    );
    function sync() {
      boxes.required.disabled = !boxes.enabled.checked;
      if (!boxes.enabled.checked) boxes.required.checked = false;
    }
    boxes.enabled.onchange = sync;
    sync();
    panel.insertAdjacentHTML(
      "beforeend",
      t(
        '<small>Die Pflicht gilt für neue Einplanungen. Bereits geplante Beiträge bleiben bestehen.</small><h3 style="margin-top:16px">E-Mail-Benachrichtigungen</h3><small>Der Ersteller und die jeweiligen zusätzlichen Empfänger erhalten eine Nachricht. Bei unbekanntem Ersteller gelten nur die eingetragenen Adressen.</small>',
        '<small>Applies to new scheduling requests. Already scheduled posts remain in the queue.</small><h3 style="margin-top:16px">Email notifications</h3><small>The creator and any additional recipients receive individual messages. If the creator is unknown, only the listed recipients are notified.</small>',
      ),
    );
    function recipients(key, name, title) {
      check(key, title);
      const area = document.createElement("textarea");
      area.rows = 2;
      area.placeholder = "name@example.org";
      area.value = (group[name] || []).join("\n");
      area.setAttribute(
        "aria-label",
        t("Zusätzliche Empfänger – ", "Additional recipients \u2013 ") + title,
      );
      panel.append(area);
      boxes[name] = area;
      function update() {
        area.disabled = !boxes[key].checked;
        area.style.opacity = area.disabled ? ".45" : "1";
      }
      boxes[key].onchange = update;
      update();
    }
    recipients(
      "comments",
      "comment_to",
      t("Bei Kommentaren benachrichtigen", "Email on comments"),
    );
    recipients(
      "approvals",
      "approval_to",
      t("Bei Freigaben benachrichtigen", "Email on approval"),
    );
    panel.insertAdjacentHTML(
      "beforeend",
      t(
        "<small>Zusätzliche Empfänger je Feld durch Komma, Semikolon oder Zeilenumbruch trennen. Jede Adresse erhält eine eigene E-Mail mit Vorschaulink.</small>",
        "<small>Separate addresses with a comma, semicolon or new line. Each person receives a separate email with the preview link.</small>",
      ),
    );
    panel.append(status);
    function values() {
      const v = { id: group.id, version: group.version };
      for (const [k, b] of Object.entries(boxes))
        v[k] =
          b.type === "checkbox"
            ? b.checked
            : b.value
                .split(/[;,\n]/)
                .map((x) => x.trim())
                .filter(Boolean);
      return v;
    }
    const initial = JSON.stringify(values());
    save.addEventListener(
      "click",
      async (e) => {
        if (pass || JSON.stringify(values()) === initial) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (pending) return;
        pending = true;
        save.disabled = true;
        try {
          const r = await fetch(url, {
            method: "PUT",
            headers,
            body: JSON.stringify(values()),
          });
          if (!r.ok) {
            fail(
              r.status === 409
                ? t(
                    "Gruppe wurde inzwischen geändert. Bitte neu öffnen.",
                    "Someone changed these settings. Reopen the group.",
                  )
                : r.status === 400
                  ? t(
                      "Bitte E-Mail-Adressen prüfen (max. 30 je Feld).",
                      "Check the email addresses (up to 30 per field).",
                    )
                  : t(
                      "Speichern fehlgeschlagen. Berechtigung und Verbindung prüfen.",
                      "Could not save. Check your permissions and connection.",
                    ),
            );
            status.scrollIntoView({ block: "nearest" });
            return;
          }
          pass = true;
          save.disabled = false;
          save.click();
        } catch {
          fail(
            t(
              "Bitte erneut öffnen und den gespeicherten Stand prüfen.",
              "Reopen this dialog to check what was saved.",
            ),
          );
        } finally {
          save.disabled = false;
          pending = false;
        }
      },
      true,
    );
  }
  function scan() {
    for (const close of document.querySelectorAll(
      "button.mantine-Modal-close",
    )) {
      const header = close.parentElement?.parentElement;
      if (
        !header ||
        !labels.includes(header.firstElementChild?.textContent.trim())
      )
        continue;
      const input = header.nextElementSibling?.querySelector(
        "input[name=name]:not([data-approvals])",
      );
      if (input?.value) mount(input);
    }
  }
  new MutationObserver(scan).observe(document.body, {
    childList: true,
    subtree: true,
  });
  scan();
})();
