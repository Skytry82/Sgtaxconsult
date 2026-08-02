/*
 * Optional follow-up chat — OFF by default, purely client-side.
 *
 * This is NOT the source of truth for any figure. The deterministic wizard/
 * calculator above (tax-rules.js + app.js) is what implements the actual
 * IRAS/CPF Board rules with citations. This chat exists only to help a user
 * phrase a follow-up question about their own results — the model can be
 * wrong, and any number it states should be checked against the panel above.
 *
 * "Bring your own key": the user pastes their own Anthropic API key, which is
 * stored only in their browser's localStorage and sent directly from the
 * browser to the Anthropic API. Nothing passes through any server we control
 * — this keeps the whole site a static, backend-free page. This also means
 * the key is visible to anyone with access to that browser profile; users
 * should use a key they're comfortable having client-side, and can revoke it
 * from the Anthropic console at any time.
 */

const CHAT_MODEL = "claude-sonnet-5";
const CHAT_STORAGE_KEY = "sg-tax-consultant-anthropic-key";

function buildChatSystemPrompt() {
  const summary = computeTaxSummary();
  return [
    "You are a follow-up assistant embedded in a Singapore personal income tax calculator.",
    "The user has already filled in a form and received a deterministic, source-cited result from that calculator — you are NOT the source of truth for any figure.",
    "Never invent a relief amount, rate, or deadline. If asked for a figure you are not certain is current, say so explicitly and point to the official IRAS (iras.gov.sg) or CPF Board (cpf.gov.sg) page instead of guessing.",
    "Never help with tax evasion, omitting income, backdating transactions, fabricating expenses, or claiming a relief without meeting its conditions.",
    "Their current calculator inputs summarise to: assessable income " + currency(summary.assessableIncome) +
      ", total reliefs claimed " + currency(summary.cappedTotal) +
      ", chargeable income " + currency(summary.chargeableIncome) +
      ", tax payable " + currency(summary.taxPayable) + " for YA " + state.ya + ".",
    "Keep answers short and point back to the relevant section of the calculator above where possible.",
  ].join(" ");
}

function initChat() {
  const toggle = el("button", { id: "chatToggle", type: "button" }, "💬 Ask a follow-up (optional)");
  const panel = el("div", { id: "chatPanel" });
  document.body.appendChild(toggle);
  document.body.appendChild(panel);

  toggle.addEventListener("click", () => {
    panel.classList.toggle("open");
    if (panel.classList.contains("open") && panel.childNodes.length === 0) renderChatPanel(panel);
  });
}

function renderChatPanel(panel) {
  panel.innerHTML = "";
  panel.appendChild(el("p", { class: "help" },
    "Optional, off by default. Bring your own Anthropic API key — it's stored only in this browser (localStorage) and sent directly to Anthropic, never to us. This chat can be wrong; the numbers above (with IRAS/CPF citations) are the source of truth."
  ));

  const storedKey = localStorage.getItem(CHAT_STORAGE_KEY) || "";
  const keyInput = el("input", { type: "text", placeholder: "sk-ant-..." });
  keyInput.value = storedKey;
  panel.appendChild(field("Anthropic API key", keyInput,
    "Get one at console.anthropic.com. Clearing this field and saving removes it from your browser."));

  const saveBtn = el("button", { class: "add-btn", type: "button" }, "Save key in this browser");
  saveBtn.addEventListener("click", () => {
    if (keyInput.value.trim()) localStorage.setItem(CHAT_STORAGE_KEY, keyInput.value.trim());
    else localStorage.removeItem(CHAT_STORAGE_KEY);
    saveBtn.textContent = "Saved";
    setTimeout(() => (saveBtn.textContent = "Save key in this browser"), 1200);
  });
  panel.appendChild(saveBtn);

  const history = el("div", { style: "margin: 0.8rem 0; max-height: 240px; overflow-y: auto;" });
  panel.appendChild(history);

  const questionInput = el("input", { type: "text", placeholder: "Ask about your results..." });
  const askBtn = el("button", { class: "add-btn", type: "button" }, "Ask");
  const askRow = el("div", { class: "slider-row" }, [questionInput, askBtn]);
  panel.appendChild(askRow);

  const messages = [];

  async function ask() {
    const question = questionInput.value.trim();
    const key = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!question) return;
    if (!key) { alert("Enter and save your Anthropic API key first."); return; }

    messages.push({ role: "user", content: question });
    appendMessage(history, "You", question);
    questionInput.value = "";
    const thinkingEl = appendMessage(history, "Assistant", "…");

    try {
      const resp = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({
          model: CHAT_MODEL,
          max_tokens: 500,
          system: buildChatSystemPrompt(),
          messages: messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        thinkingEl.querySelector(".msg-body").textContent = "Error: " + resp.status + " " + errText.slice(0, 200);
        return;
      }
      const data = await resp.json();
      const text = (data.content || []).map((b) => b.text || "").join("");
      thinkingEl.querySelector(".msg-body").textContent = text;
      messages.push({ role: "assistant", content: text });
    } catch (e) {
      thinkingEl.querySelector(".msg-body").textContent = "Request failed: " + e.message;
    }
  }

  askBtn.addEventListener("click", ask);
  questionInput.addEventListener("keydown", (e) => { if (e.key === "Enter") ask(); });
}

function appendMessage(container, who, text) {
  const node = el("div", { style: "margin-bottom:0.6rem;" }, [
    el("div", { style: "font-weight:600; font-size:0.78rem; color:var(--muted);" }, who),
    el("div", { class: "msg-body" }, text),
  ]);
  container.appendChild(node);
  container.scrollTop = container.scrollHeight;
  return node;
}

initChat();
