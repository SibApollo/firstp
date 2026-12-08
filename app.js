(() => {
  const yearEl = document.getElementById("current-year");
  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  // Mobile menu toggle
  const menuToggle = document.getElementById("menu-toggle");
  const mobileNav = document.getElementById("mobile-nav");
  if (menuToggle && mobileNav) {
    menuToggle.addEventListener("click", () => {
      const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
      menuToggle.setAttribute("aria-expanded", String(!isOpen));
      mobileNav.hidden = isOpen;
    });

    mobileNav.querySelectorAll("a, button").forEach((el) => {
      el.addEventListener("click", () => {
        menuToggle.setAttribute("aria-expanded", "false");
        mobileNav.hidden = true;
      });
    });
  }

  // FAQ accordion
  document.querySelectorAll(".faq-question").forEach((btn) => {
    btn.addEventListener("click", () => {
      const expanded = btn.getAttribute("aria-expanded") === "true";
      const answer = btn.nextElementSibling;
      btn.setAttribute("aria-expanded", String(!expanded));
      if (answer) {
        answer.hidden = expanded;
      }
    });
  });

  // Booking Modal
  const modal = document.getElementById("booking-modal");
  const modalClose = document.getElementById("modal-close");
  const successClose = document.getElementById("success-close");
  const formView = document.getElementById("booking-form-view");
  const successView = document.getElementById("booking-success-view");
  const form = document.getElementById("booking-form");
  const formError = document.getElementById("form-error");
  const submitBtn = document.getElementById("submit-booking");
  const formatSelect = document.getElementById("session-format");
  const nameInput = document.getElementById("client-name");
  const dateInput = document.getElementById("client-date");
  const summaryEl = document.getElementById("booking-summary");

  if (dateInput) {
    const today = new Date().toISOString().split("T")[0];
    dateInput.min = today;
  }

  let lastFocusedEl = null;

  function openModal(preselectedFormat) {
    if (!modal) return;
    lastFocusedEl = document.activeElement;
    if (formView && successView) {
      formView.hidden = false;
      successView.hidden = true;
    }
    if (formError) {
      formError.hidden = true;
      formError.textContent = "";
    }
    if (preselectedFormat && formatSelect) {
      formatSelect.value = preselectedFormat;
    }
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => {
      nameInput?.focus();
    }, 30);
  }

  function closeModal() {
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = "";
    if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
      lastFocusedEl.focus();
    }
  }

  document.querySelectorAll("[data-open-booking]").forEach((trigger) => {
    trigger.addEventListener("click", () => {
      const format = trigger.getAttribute("data-format");
      openModal(format);
    });
  });

  modalClose?.addEventListener("click", closeModal);
  successClose?.addEventListener("click", closeModal);

  modal?.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && modal && !modal.hidden) {
      closeModal();
    }
  });

  function showError(message) {
    if (!formError) return;
    formError.textContent = message;
    formError.hidden = false;
  }

  function saveToLocalStorage(booking) {
    try {
      const existing = JSON.parse(localStorage.getItem("psychologist_bookings") || "[]");
      existing.push(booking);
      localStorage.setItem("psychologist_bookings", JSON.stringify(existing));
    } catch {
      // Ignore storage quota/privacy errors
    }
  }

  function renderSummary(booking) {
    if (!summaryEl) return;
    summaryEl.innerHTML = "";
    const rows = [
      ["Имя", booking.name],
      ["Связь", `${booking.contactMethod}: ${booking.contact}`],
      ["Формат", booking.format],
      ["Время", booking.preferredTime],
    ];
    if (booking.preferredDate) {
      rows.push(["Дата", booking.preferredDate]);
    }
    if (booking.note) {
      rows.push(["Запрос", booking.note]);
    }

    rows.forEach(([label, value]) => {
      const row = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = `${label}: `;
      const span = document.createElement("span");
      span.textContent = value;
      row.append(strong, span);
      summaryEl.appendChild(row);
    });
  }

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (formError) {
      formError.hidden = true;
      formError.textContent = "";
    }

    const formData = new FormData(form);
    const booking = {
      name: String(formData.get("name") || "").trim(),
      contactMethod: String(formData.get("contactMethod") || "Telegram").trim(),
      contact: String(formData.get("contact") || "").trim(),
      format: String(formData.get("format") || "Онлайн-консультация").trim(),
      preferredTime: String(formData.get("preferredTime") || "Любое удобное").trim(),
      preferredDate: String(formData.get("preferredDate") || "").trim(),
      note: String(formData.get("note") || "").trim(),
      consent: Boolean(formData.get("consent")),
    };

    if (!booking.name) {
      showError("Пожалуйста, укажите ваше имя.");
      nameInput?.focus();
      return;
    }

    if (!booking.contact) {
      showError("Пожалуйста, укажите телефон или ник для связи.");
      document.getElementById("client-contact")?.focus();
      return;
    }

    if (!booking.consent) {
      showError("Подтвердите, пожалуйста, согласие на обработку контактных данных.");
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Отправляем...";
    }

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(booking),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
    } catch {
      // Fallback for static file opening without backend
      saveToLocalStorage({
        ...booking,
        createdAt: new Date().toISOString(),
      });
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Отправить заявку";
      }
    }

    renderSummary(booking);
    form.reset();
    if (formView && successView) {
      formView.hidden = true;
      successView.hidden = false;
    }
  });
})();
