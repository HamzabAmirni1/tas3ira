/**
 * ================================================================
 * حاسبة سعر البيع الاحترافية — Application principale (app.js)
 * Version : 2.0
 * ================================================================
 * Structure :
 *   1. Configuration des devises (CURRENCIES)
 *   2. Références DOM
 *   3. État de l'application (AppState)
 *   4. Utilitaires (formatage, validation, parsing)
 *   5. Gestion de la devise
 *   6. Section charges (accordéon + champs dynamiques)
 *   7. Logique de calcul
 *   8. Affichage des résultats
 *   9. Historique (localStorage)
 *  10. Réinitialisation
 *  11. Écouteurs d'événements
 *  12. Initialisation
 * ================================================================
 */

"use strict";

/* ────────────────────────────────────────────────────────────────
   1. CONFIGURATION DES DEVISES — إعداد العملات
   ──────────────────────────────────────────────────────────────── */

/**
 * كائن إعدادات العملات المدعومة.
 * rate: معدل التحويل من الدينار الجزائري (DZD = 1).
 */
const CURRENCIES = {
  DZD: { symbol: "DA", name: "Dinar algérien", flag: "🇩🇿", rate: 1 },
  MAD: { symbol: "MAD", name: "Dirham marocain", flag: "🇲🇦", rate: 0.13 },
  EUR: { symbol: "€", name: "Euro", flag: "🇪🇺", rate: 0.0068 },
  USD: { symbol: "$", name: "Dollar américain", flag: "🇺🇸", rate: 0.0074 },
};

/** مفتاح التخزين المحلي لسجل الحسابات */
const STORAGE_KEY = "ts3ira_history";

/** الحد الأقصى لعدد إدخالات السجل */
const MAX_HISTORY = 50;

/* ────────────────────────────────────────────────────────────────
   2. RÉFÉRENCES DOM — مراجع عناصر الصفحة
   ──────────────────────────────────────────────────────────────── */
const DOM = {
  // النموذج
  form: document.getElementById("calculatorForm"),
  currencySelect: document.getElementById("currencySelect"),
  purchasePrice: document.getElementById("purchasePrice"),
  purchasePriceError: document.getElementById("purchasePriceError"),
  purchaseCurrencyBadge: document.getElementById("purchaseCurrencyBadge"),

  // قسم الأعباء الإضافية
  chargesToggle: document.getElementById("chargesToggle"),
  chargesContent: document.getElementById("chargesContent"),
  chargesCount: document.getElementById("chargesCount"),
  chargeTransport: document.getElementById("chargeTransport"),
  chargePackaging: document.getElementById("chargePackaging"),
  chargeTaxes: document.getElementById("chargeTaxes"),
  extraChargesContainer: document.getElementById("extraChargesContainer"),
  addChargeBtn: document.getElementById("addChargeBtn"),

  // هامش الربح
  marginPercent: document.getElementById("marginPercent"),
  marginFixed: document.getElementById("marginFixed"),
  marginValue: document.getElementById("marginValue"),
  marginValueError: document.getElementById("marginValueError"),
  marginLabel: document.getElementById("marginLabel"),
  marginBadge: document.getElementById("marginBadge"),

  // أزرار
  calculateBtn: document.getElementById("calculateBtn"),
  btnSpinner: document.getElementById("btnSpinner"),
  btnText: document.getElementById("btnText"),
  resetBtn: document.getElementById("resetBtn"),

  // النتائج
  resultsSection: document.getElementById("resultsSection"),
  resultsCurrencyTag: document.getElementById("resultsCurrencyTag"),
  resultTotalCost: document.getElementById("resultTotalCost"),
  subTotalCost: document.getElementById("subTotalCost"),
  resultMargin: document.getElementById("resultMargin"),
  subMargin: document.getElementById("subMargin"),
  resultSellingPrice: document.getElementById("resultSellingPrice"),
  resultNetProfit: document.getElementById("resultNetProfit"),
  subNetProfit: document.getElementById("subNetProfit"),

  // السجل
  historyBody: document.getElementById("historyBody"),
  historyEmpty: document.getElementById("historyEmpty"),
  historyTable: document.getElementById("historyTable"),
  clearHistoryBtn: document.getElementById("clearHistoryBtn"),

  // التذييل
  footerYear: document.getElementById("footerYear"),

  // شارات العملة للأعباء
  chargeCurrencyBadges: document.querySelectorAll(".charge-currency-badge"),
};

/* ────────────────────────────────────────────────────────────────
   3. ÉTAT DE L'APPLICATION — حالة التطبيق
   ──────────────────────────────────────────────────────────────── */
const AppState = {
  /** العملة المحددة حالياً */
  currentCurrency: "DZD",

  /** نتائج الحساب الأخير (null إذا لم يتم الحساب بعد) */
  lastResult: null,

  /** عداد حقول الأعباء الديناميكية */
  extraChargeCount: 0,
};

/* ────────────────────────────────────────────────────────────────
   4. UTILITAIRES — الدوال المساعدة
   ──────────────────────────────────────────────────────────────── */

/**
 * تنسيق مبلغ رقمي بفاصل الآلاف + رمز العملة.
 * @param {number} amount  - المبلغ الرقمي
 * @param {string} currencyCode - رمز العملة (DZD, MAD, EUR, USD)
 * @returns {string}  مثال: "12,500.50 د.ج"
 */
function formatAmount(amount, currencyCode) {
  const cur = CURRENCIES[currencyCode] || CURRENCIES.DZD;

  // تحديد عدد الخانات العشرية حسب العملة
  const decimals = currencyCode === "EUR" || currencyCode === "USD" ? 2 : 2;

  const formatted = amount.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  return `${formatted} ${cur.symbol}`;
}

/**
 * تحويل نص مدخل إلى رقم عشري (يتجاهل الفواصل).
 * @param {string} str - النص المدخل
 * @returns {number} الرقم العشري، أو NaN إذا كان غير صالح
 */
function parseNumber(str) {
  if (typeof str !== "string") return NaN;
  // إزالة الفواصل ومسافات، ثم التحويل
  const clean = str.replace(/,/g, "").replace(/\s/g, "").trim();
  return parseFloat(clean);
}

/**
 * تنسيق نص الإدخال أثناء الكتابة (إضافة فاصل آلاف).
 * @param {HTMLInputElement} input - حقل الإدخال
 */
function formatInputLive(input) {
  const cursorPos = input.selectionStart;
  const rawValue = input.value.replace(/,/g, "");

  // السماح فقط بالأرقام والنقطة العشرية
  const cleaned = rawValue.replace(/[^\d.]/g, "");

  // التأكد من عدم وجود أكثر من نقطة عشرية واحدة
  const parts = cleaned.split(".");
  let integer = parts[0] || "";
  const decimal = parts.length > 1 ? "." + parts[1] : "";

  // إضافة فاصل الآلاف
  if (integer.length > 0) {
    integer = parseInt(integer, 10).toLocaleString("en-US");
  }

  const newValue = integer + decimal;
  const oldLength = input.value.length;
  input.value = newValue;

  // ضبط موضع المؤشر بعد إعادة التنسيق
  const diff = newValue.length - oldLength;
  try {
    input.setSelectionRange(cursorPos + diff, cursorPos + diff);
  } catch (e) {
    /* تجاهل خطأ حقول لا تدعم ذلك */
  }
}

/**
 * التحقق من صحة حقل إدخال وإظهار رسالة الخطأ أو مسحها.
 * @param {HTMLInputElement} inputEl  - حقل الإدخال
 * @param {HTMLElement}      errorEl  - عنصر رسالة الخطأ
 * @param {object}           options  - خيارات التحقق
 * @returns {boolean} true إذا كانت القيمة صالحة
 */
function validateField(inputEl, errorEl, options = {}) {
  const {
    required = true,
    allowZero = false,
    allowNeg = false,
    max = Infinity,
    label = "القيمة",
  } = options;

  const value = parseNumber(inputEl.value);

  // حقل فارغ
  if (inputEl.value.trim() === "" && required) {
    setError(inputEl, errorEl, `⚠ Veuillez saisir ${label}`);
    return false;
  }

  // Valeur non numérique
  if (isNaN(value)) {
    setError(inputEl, errorEl, `⚠ Veuillez saisir un nombre valide`);
    return false;
  }

  // Valeur négative
  if (!allowNeg && value < 0) {
    setError(inputEl, errorEl, `⚠ ${label} ne peut pas être négatif(e)`);
    return false;
  }

  // Valeur zéro non autorisée
  if (!allowZero && value === 0 && required) {
    setError(inputEl, errorEl, `⚠ ${label} doit être supérieur(e) à zéro`);
    return false;
  }

  // Dépassement de la valeur maximale
  if (value > max) {
    setError(
      inputEl,
      errorEl,
      `⚠ La valeur dépasse le maximum autorisé (${max}%)`,
    );
    return false;
  }

  // القيمة صحيحة
  clearError(inputEl, errorEl);
  return true;
}

/** تعيين حالة الخطأ على حقل ما */
function setError(inputEl, errorEl, message) {
  inputEl.classList.add("input-error");
  inputEl.classList.remove("input-success");
  if (errorEl) {
    errorEl.textContent = message;
    errorEl.style.display = "flex";
  }
}

/** مسح حالة الخطأ على حقل ما */
function clearError(inputEl, errorEl) {
  inputEl.classList.remove("input-error");
  inputEl.classList.add("input-success");
  if (errorEl) {
    errorEl.textContent = "";
  }
}

/**
 * تنسيق التاريخ والوقت الحالي بالعربية.
 * @returns {string}  مثال: "الأحد 14 يوليو 2025، 10:30 م"
 */
function formatDateTime(isoString) {
  const date = isoString ? new Date(isoString) : new Date();
  const options = {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  };
  return date.toLocaleString("fr-DZ", options);
}

/* ────────────────────────────────────────────────────────────────
   5. GESTION DE LA DEVISE — إدارة العملة
   ──────────────────────────────────────────────────────────────── */

/**
 * تحديث جميع شارات العملة في الصفحة عند تغيير العملة.
 * @param {string} currencyCode - رمز العملة الجديدة
 */
function updateCurrencyBadges(currencyCode) {
  const cur = CURRENCIES[currencyCode];
  if (!cur) return;

  // شارة حقل سعر الشراء
  DOM.purchaseCurrencyBadge.textContent = cur.symbol;

  // شارة هامش الربح (تبقى % أو تتغير حسب نوع الهامش)
  updateMarginBadge();

  // شارات الأعباء الثابتة
  DOM.chargeCurrencyBadges.forEach((badge) => {
    badge.textContent = cur.symbol;
  });

  // شارات الأعباء الديناميكية
  const dynamicBadges = DOM.extraChargesContainer.querySelectorAll(
    ".input-currency-badge",
  );
  dynamicBadges.forEach((badge) => {
    badge.textContent = cur.symbol;
  });

  // تحديث شارة العملة في قسم النتائج
  DOM.resultsCurrencyTag.textContent = `${currencyCode} ${cur.flag}`;

  // إعادة حساب النتائج إذا كانت ظاهرة
  if (AppState.lastResult && !DOM.resultsSection.hidden) {
    displayResults(AppState.lastResult, currencyCode);
  }
}

/**
 * تحديث نص label وشارة حقل الهامش حسب نوعه.
 */
function updateMarginBadge() {
  const isPercent = DOM.marginPercent.checked;
  const cur = CURRENCIES[AppState.currentCurrency];

  if (isPercent) {
    DOM.marginBadge.textContent = "%";
    DOM.marginLabel.textContent = "Valeur de la marge (%)";
    DOM.marginValue.placeholder = "Ex : 25 (taux en %)";
    DOM.marginValue.inputMode = "decimal";
  } else {
    DOM.marginBadge.textContent = cur ? cur.symbol : "DA";
    DOM.marginLabel.textContent = "Valeur de la marge (montant fixe)";
    DOM.marginValue.placeholder = "Ex : 500 (montant fixe)";
    DOM.marginValue.inputMode = "decimal";
  }
}

/* ────────────────────────────────────────────────────────────────
   6. SECTION DES CHARGES — إدارة قسم الأعباء
   ──────────────────────────────────────────────────────────────── */

/**
 * فتح أو إغلاق قسم الأعباء الإضافية.
 */
function toggleChargesSection() {
  const isExpanded = DOM.chargesToggle.getAttribute("aria-expanded") === "true";

  if (isExpanded) {
    DOM.chargesToggle.setAttribute("aria-expanded", "false");
    DOM.chargesContent.hidden = true;
  } else {
    DOM.chargesToggle.setAttribute("aria-expanded", "true");
    DOM.chargesContent.hidden = false;
  }
}

/**
 * إضافة حقل عبء جديد ديناميكياً.
 */
function addExtraCharge() {
  AppState.extraChargeCount++;
  const id = `extra_charge_${AppState.extraChargeCount}`;
  const cur = CURRENCIES[AppState.currentCurrency];

  const row = document.createElement("div");
  row.classList.add("extra-charge-row");
  row.setAttribute("role", "listitem");
  row.dataset.chargeId = id;

  row.innerHTML = `
    <div class="extra-label-input">
      <label class="extra-charge-label" for="${id}_name">Nom de la charge</label>
      <input
        type="text"
        id="${id}_name"
        class="form-input"
        placeholder="Ex : Maintenance, Stockage..."
        style="padding-left:1rem;"
        aria-label="Nom de la charge supplémentaire"
      />
    </div>
    <div class="extra-value-input">
      <label class="extra-charge-label" for="${id}_value">Montant</label>
      <div class="input-wrapper">
        <input
          type="text"
          id="${id}_value"
          class="form-input charge-input extra-charge-value"
          placeholder="0"
          inputmode="decimal"
          autocomplete="off"
          data-charge-id="${id}"
          aria-label="Montant de la charge supplémentaire"
        />
        <span class="input-currency-badge dynamic-charge-badge">${cur ? cur.symbol : "DA"}</span>
      </div>
    </div>
    <button
      type="button"
      class="remove-charge-btn"
      data-target="${id}"
      aria-label="Supprimer cette charge"
      title="Supprimer"
    >×</button>
  `;

  // ربط حدث الإزالة
  const removeBtn = row.querySelector(".remove-charge-btn");
  removeBtn.addEventListener("click", () => removeExtraCharge(row));

  // تنسيق حي لحقل القيمة
  const valueInput = row.querySelector(".extra-charge-value");
  valueInput.addEventListener("input", () => formatInputLive(valueInput));

  DOM.extraChargesContainer.appendChild(row);
  updateChargesCount();

  // التركيز على حقل اسم العبء الجديد
  row.querySelector(`#${id}_name`).focus();
}

/**
 * إزالة صف عبء ديناميكي.
 * @param {HTMLElement} rowEl - عنصر الصف
 */
function removeExtraCharge(rowEl) {
  rowEl.style.animation = "fadeInUp 0.2s ease reverse";
  rowEl.style.opacity = "0";
  rowEl.style.transform = "translateX(20px)";
  rowEl.style.transition = "opacity 0.2s ease, transform 0.2s ease";

  setTimeout(() => {
    rowEl.remove();
    updateChargesCount();
  }, 200);
}

/**
 * حذف جميع الأعباء الديناميكية (عند إعادة التعيين).
 */
function clearExtraCharges() {
  DOM.extraChargesContainer.innerHTML = "";
  AppState.extraChargeCount = 0;
  updateChargesCount();
}

/**
 * تحديث شارة عداد الأعباء في زر الأكورديون.
 */
function updateChargesCount() {
  // جمع كل الأعباء ذات قيمة (الثلاثة الثابتة + الديناميكية)
  const allChargeInputs = getAllChargeInputs();
  const nonZeroCount = allChargeInputs.filter((inp) => {
    const v = parseNumber(inp.value);
    return !isNaN(v) && v > 0;
  }).length;

  if (nonZeroCount > 0) {
    DOM.chargesCount.textContent = nonZeroCount;
    DOM.chargesCount.classList.add("visible");
  } else {
    DOM.chargesCount.classList.remove("visible");
  }
}

/**
 * الحصول على جميع حقول الأعباء (الثابتة + الديناميكية).
 * @returns {HTMLInputElement[]}
 */
function getAllChargeInputs() {
  const fixed = [DOM.chargeTransport, DOM.chargePackaging, DOM.chargeTaxes];
  const dynamic = Array.from(
    DOM.extraChargesContainer.querySelectorAll(".extra-charge-value"),
  );
  return [...fixed, ...dynamic];
}

/* ────────────────────────────────────────────────────────────────
   7. LOGIQUE DE CALCUL — منطق الحساب
   ──────────────────────────────────────────────────────────────── */

/**
 * التحقق من صحة جميع حقول النموذج.
 * @returns {boolean}
 */
function validateForm() {
  let valid = true;

  // التحقق من سعر الشراء
  const ppValid = validateField(DOM.purchasePrice, DOM.purchasePriceError, {
    required: true,
    allowZero: false,
    allowNeg: false,
    label: "le prix d'achat",
  });
  if (!ppValid) valid = false;

  // التحقق من قيمة الهامش
  const isPercent = DOM.marginPercent.checked;
  const mvValid = validateField(DOM.marginValue, DOM.marginValueError, {
    required: true,
    allowZero: false,
    allowNeg: false,
    max: isPercent ? 10000 : Infinity,
    label: "la marge bénéficiaire",
  });
  if (!mvValid) valid = false;

  return valid;
}

/**
 * إجراء الحساب الفعلي وإرجاع النتائج.
 * @returns {object|null} كائن النتائج أو null في حالة الخطأ
 */
function calculate() {
  const currencyCode = DOM.currencySelect.value;
  const cur = CURRENCIES[currencyCode];

  // سعر الشراء بالعملة المحددة (نحوّله داخلياً إلى DZD)
  const purchasePriceRaw = parseNumber(DOM.purchasePrice.value);

  // تحويل سعر الشراء إلى DZD للحساب الداخلي
  const purchasePriceDZD = purchasePriceRaw / cur.rate;

  // جمع الأعباء (بالعملة المحددة → DZD)
  const chargeInputs = getAllChargeInputs();
  let totalChargesDZD = 0;

  chargeInputs.forEach((inp) => {
    const v = parseNumber(inp.value);
    if (!isNaN(v) && v > 0) {
      totalChargesDZD += v / cur.rate;
    }
  });

  // إجمالي التكلفة بالـ DZD
  const totalCostDZD = purchasePriceDZD + totalChargesDZD;

  // حساب الهامش
  const marginRaw = parseNumber(DOM.marginValue.value);
  const isPercent = DOM.marginPercent.checked;

  let marginDZD;
  if (isPercent) {
    // الهامش = إجمالي التكلفة × النسبة / 100
    marginDZD = totalCostDZD * (marginRaw / 100);
  } else {
    // الهامش مبلغ ثابت بالعملة المحددة → تحويل إلى DZD
    marginDZD = marginRaw / cur.rate;
  }

  // سعر البيع والربح الصافي
  const sellingPriceDZD = totalCostDZD + marginDZD;
  const netProfitDZD = marginDZD; // = sellingPrice - totalCost

  // تحويل النتائج إلى العملة المحددة للعرض
  const result = {
    currency: currencyCode,
    purchasePrice: purchasePriceRaw, // بالعملة المحددة
    totalCost: totalCostDZD * cur.rate, // بالعملة المحددة
    margin: marginDZD * cur.rate, // بالعملة المحددة
    sellingPrice: sellingPriceDZD * cur.rate, // بالعملة المحددة
    netProfit: netProfitDZD * cur.rate, // بالعملة المحددة
    marginType: isPercent ? "percent" : "fixed",
    marginValue: marginRaw,
    timestamp: new Date().toISOString(),
  };

  AppState.lastResult = result;
  return result;
}

/* ────────────────────────────────────────────────────────────────
   8. AFFICHAGE DES RÉSULTATS — عرض النتائج
   ──────────────────────────────────────────────────────────────── */

/**
 * تحديث عناصر النتائج بالقيم المحسوبة.
 * @param {object} result       - نتائج الحساب
 * @param {string} currencyCode - رمز العملة
 */
function displayResults(result, currencyCode) {
  const cur = CURRENCIES[currencyCode];

  // ── إجمالي التكلفة ──
  DOM.resultTotalCost.textContent = formatAmount(
    result.totalCost,
    currencyCode,
  );
  DOM.subTotalCost.textContent = `Prix d'achat + charges (${formatAmount(result.purchasePrice, currencyCode)})`;

  // ── هامش الربح ──
  DOM.resultMargin.textContent = formatAmount(result.margin, currencyCode);
  if (result.marginType === "percent") {
    DOM.subMargin.textContent = `Taux de marge : ${result.marginValue}%`;
  } else {
    DOM.subMargin.textContent = `Montant fixe prédéfini`;
  }

  // ── سعر البيع النهائي ──
  DOM.resultSellingPrice.textContent = formatAmount(
    result.sellingPrice,
    currencyCode,
  );

  // ── صافي الربح ──
  DOM.resultNetProfit.textContent = formatAmount(
    result.netProfit,
    currencyCode,
  );
  const profitPct =
    result.totalCost > 0
      ? ((result.netProfit / result.totalCost) * 100).toFixed(1)
      : "0.0";
  DOM.subNetProfit.textContent = `Marge nette : ${profitPct}%`;

  // تلوين صافي الربح (أخضر/أحمر)
  DOM.resultNetProfit.classList.toggle(
    "value-profit-positive",
    result.netProfit >= 0,
  );
  DOM.resultNetProfit.classList.toggle(
    "value-profit-negative",
    result.netProfit < 0,
  );

  // شارة العملة
  DOM.resultsCurrencyTag.textContent = `${currencyCode} ${cur.flag}`;
}

/**
 * إظهار قسم النتائج مع تأثير الظهور.
 */
function showResultsSection() {
  if (DOM.resultsSection.hidden) {
    DOM.resultsSection.hidden = false;
    // إعادة تشغيل الأنيميشن
    DOM.resultsSection.style.animation = "none";
    void DOM.resultsSection.offsetHeight; // reflow
    DOM.resultsSection.style.animation = "";

    // تمرير ناعم نحو النتائج
    setTimeout(() => {
      DOM.resultsSection.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 100);
  }
}

/* ────────────────────────────────────────────────────────────────
   9. HISTORIQUE — إدارة السجل
   ──────────────────────────────────────────────────────────────── */

/**
 * قراءة سجل الحسابات من التخزين المحلي.
 * @returns {Array}
 */
function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.warn("Erreur lors de la lecture de l'historique :", e);
    return [];
  }
}

/**
 * حفظ مدخل جديد في سجل التخزين المحلي.
 * @param {object} result - نتائج الحساب
 */
function saveToHistory(result) {
  try {
    let history = loadHistory();

    // إضافة المدخل الجديد في بداية المصفوفة
    history.unshift({
      timestamp: result.timestamp,
      currency: result.currency,
      purchasePrice: result.purchasePrice,
      totalCost: result.totalCost,
      sellingPrice: result.sellingPrice,
      netProfit: result.netProfit,
      marginType: result.marginType,
      marginValue: result.marginValue,
    });

    // تقييد الحد الأقصى
    if (history.length > MAX_HISTORY) {
      history = history.slice(0, MAX_HISTORY);
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch (e) {
    console.warn("Erreur lors de la sauvegarde de l'historique :", e);
  }
}

/**
 * رسم جدول السجل من البيانات المخزنة.
 */
function renderHistory() {
  const history = loadHistory();

  if (history.length === 0) {
    DOM.historyEmpty.hidden = false;
    DOM.historyTable.hidden = true;
    return;
  }

  DOM.historyEmpty.hidden = true;
  DOM.historyTable.hidden = false;

  // بناء صفوف الجدول
  const rows = history.map((entry, index) => {
    const cur = CURRENCIES[entry.currency] || CURRENCIES.DZD;
    const profitClass =
      entry.netProfit >= 0 ? "profit-positive-badge" : "profit-negative-badge";
    const profitPrefix = entry.netProfit >= 0 ? "▲ " : "▼ ";

    return `
      <tr style="animation: fadeInUp 0.3s ease ${index * 0.03}s both;">
        <td>${formatDateTime(entry.timestamp)}</td>
        <td>${formatAmount(entry.purchasePrice, entry.currency)}</td>
        <td>${formatAmount(entry.totalCost, entry.currency)}</td>
        <td><strong>${formatAmount(entry.sellingPrice, entry.currency)}</strong></td>
        <td class="${profitClass}">${profitPrefix}${formatAmount(Math.abs(entry.netProfit), entry.currency)}</td>
        <td>
          <span class="currency-badge">
            ${cur.flag} ${entry.currency}
          </span>
        </td>
      </tr>
    `;
  });

  DOM.historyBody.innerHTML = rows.join("");
}

/**
 * مسح جميع سجلات الحسابات.
 */
function clearHistory() {
  // تأكيد المستخدم
  const confirmed = window.confirm(
    "Êtes-vous sûr de vouloir effacer tout l'historique des calculs ?\nCette action est irréversible.",
  );
  if (!confirmed) return;

  localStorage.removeItem(STORAGE_KEY);
  renderHistory();
}

/* ────────────────────────────────────────────────────────────────
   10. RÉINITIALISATION — إعادة التعيين
   ──────────────────────────────────────────────────────────────── */

/**
 * إعادة تعيين النموذج بالكامل.
 */
function resetForm() {
  // مسح حقول الإدخال
  DOM.purchasePrice.value = "";
  DOM.chargeTransport.value = "";
  DOM.chargePackaging.value = "";
  DOM.chargeTaxes.value = "";
  DOM.marginValue.value = "";

  // إعادة تعيين العملة إلى DZD
  DOM.currencySelect.value = "DZD";
  AppState.currentCurrency = "DZD";

  // إعادة تعيين نوع الهامش إلى نسبة مئوية
  DOM.marginPercent.checked = true;
  updateMarginBadge();

  // مسح الأعباء الديناميكية
  clearExtraCharges();

  // إغلاق قسم الأعباء
  DOM.chargesToggle.setAttribute("aria-expanded", "false");
  DOM.chargesContent.hidden = true;

  // إخفاء النتائج
  DOM.resultsSection.hidden = true;
  AppState.lastResult = null;

  // مسح أخطاء التحقق
  clearError(DOM.purchasePrice, DOM.purchasePriceError);
  clearError(DOM.marginValue, DOM.marginValueError);

  // تحديث الشارات
  updateCurrencyBadges("DZD");

  // إعادة عداد الأعباء
  updateChargesCount();

  // التركيز على أول حقل
  DOM.purchasePrice.focus();
}

/* ────────────────────────────────────────────────────────────────
   11. ÉCOUTEURS D'ÉVÉNEMENTS — ربط الأحداث
   ──────────────────────────────────────────────────────────────── */

/**
 * ربط جميع أحداث الصفحة بالدوال المناسبة.
 */
function bindEvents() {
  // ── تغيير العملة ──
  DOM.currencySelect.addEventListener("change", function () {
    AppState.currentCurrency = this.value;
    updateCurrencyBadges(this.value);
  });

  // ── تنسيق حقل سعر الشراء أثناء الكتابة ──
  DOM.purchasePrice.addEventListener("input", function () {
    formatInputLive(this);
    updateChargesCount();
    // مسح الخطأ أثناء الكتابة
    if (this.value.trim() !== "") {
      clearError(this, DOM.purchasePriceError);
    }
  });

  // ── تنسيق حقل الهامش أثناء الكتابة ──
  DOM.marginValue.addEventListener("input", function () {
    if (DOM.marginPercent.checked) {
      // لا نضع فاصل آلاف للنسبة
      this.value = this.value.replace(/[^\d.]/g, "");
    } else {
      formatInputLive(this);
    }
    if (this.value.trim() !== "") {
      clearError(this, DOM.marginValueError);
    }
  });

  // ── تنسيق حقول الأعباء الثابتة أثناء الكتابة ──
  [DOM.chargeTransport, DOM.chargePackaging, DOM.chargeTaxes].forEach((inp) => {
    inp.addEventListener("input", function () {
      formatInputLive(this);
      updateChargesCount();
    });
  });

  // ── تغيير نوع الهامش ──
  document.querySelectorAll('input[name="marginType"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      DOM.marginValue.value = ""; // مسح القيمة القديمة
      clearError(DOM.marginValue, DOM.marginValueError);
      updateMarginBadge();
    });
  });

  // ── فتح/إغلاق قسم الأعباء ──
  DOM.chargesToggle.addEventListener("click", toggleChargesSection);

  // ── إضافة عبء جديد ──
  DOM.addChargeBtn.addEventListener("click", addExtraCharge);

  // ── إرسال النموذج (الحساب) ──
  DOM.form.addEventListener("submit", handleCalculate);

  // ── إعادة التعيين ──
  DOM.resetBtn.addEventListener("click", resetForm);

  // ── مسح السجل ──
  DOM.clearHistoryBtn.addEventListener("click", clearHistory);

  // ── مؤشرات الكيبورد لإمكانية الوصول ──
  DOM.purchasePrice.addEventListener("keydown", (e) => {
    if (e.key === "Enter") DOM.form.dispatchEvent(new Event("submit"));
  });
}

/**
 * معالج حدث إرسال النموذج (زر «احسب السعر»).
 * @param {Event} e
 */
function handleCalculate(e) {
  e.preventDefault();

  // التحقق من صحة البيانات
  if (!validateForm()) {
    // تمرير إلى أول حقل خاطئ
    const firstError = DOM.form.querySelector(".input-error");
    if (firstError) firstError.focus();
    return;
  }

  // حالة التحميل على الزر
  DOM.calculateBtn.classList.add("loading");
  DOM.calculateBtn.disabled = true;

  // تأخير قصير لإظهار حالة التحميل (UX)
  setTimeout(() => {
    try {
      // الحساب
      const result = calculate();

      // عرض النتائج
      displayResults(result, result.currency);
      showResultsSection();

      // حفظ في السجل
      saveToHistory(result);
      renderHistory();
    } catch (err) {
      console.error("Erreur lors du calcul :", err);
      alert(
        "Une erreur inattendue s'est produite. Veuillez vérifier les données saisies.",
      );
    } finally {
      // إعادة الزر إلى حالته الطبيعية
      DOM.calculateBtn.classList.remove("loading");
      DOM.calculateBtn.disabled = false;
    }
  }, 450);
}

/* ────────────────────────────────────────────────────────────────
   12. INITIALISATION — تهيئة التطبيق عند التحميل
   ──────────────────────────────────────────────────────────────── */

/**
 * نقطة البداية: تُستدعى عند اكتمال تحميل الصفحة.
 */
function init() {
  // ── سنة الحقوق في التذييل ──
  if (DOM.footerYear) {
    DOM.footerYear.textContent = new Date().getFullYear();
  }

  // ── تهيئة شارات العملة الافتراضية ──
  updateCurrencyBadges("DZD");

  // ── تهيئة badge الهامش ──
  updateMarginBadge();

  // ── تحميل وعرض السجل المخزن ──
  renderHistory();

  // ── ربط الأحداث ──
  bindEvents();

  // ── رسالة ترحيب في وحدة التحكم (للمطورين) ──
  console.log(
    "%c Calculateur de Prix de Vente v2.0 %c Prêt ✓",
    "background:#1a6b3c;color:#f0d060;padding:4px 10px;border-radius:4px 0 0 4px;font-weight:bold;",
    "background:#124d2b;color:#fff;padding:4px 10px;border-radius:0 4px 4px 0;",
  );
}

// ── تشغيل التطبيق عند جاهزية DOM ──
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}
