// Digitixx — one checkout link per product.
// Paste a single Chariow/Stripe checkout URL per product. If it is empty,
// the button opens a pre-filled order email instead.
const LINKS = {
  "moon-mountain": { url: "" },
  "violet-nebula": { url: "" },
  "wet-forest": { url: "" },
  "wild-life": { url: "" },
  "wedding-dress": { url: "" },
  "flowers": { url: "" },
  "calm-wall-collection": { url: "" }
};

const CONTACT_EMAIL = "yannickhoundonou11@gmail.com";

function currentT() {
  const raw = document.documentElement.lang || "en";
  const lang = raw === "pt-PT" ? "pt" : raw;
  return (window.I18N && window.I18N[lang]) || window.I18N.en;
}

function buy(key) {
  const t = currentT();
  const url = LINKS[key] && LINKS[key].url;
  if (!url) {
    const product = (t.products && t.products[key]) || { name: key };
    const subject = t.mail.subject.replace("{name}", product.name);
    const body = [
      t.mail.greeting,
      "",
      t.mail.line1.replace("{name}", product.name),
      "",
      t.mail.line3,
      ""
    ].join("\n");
    window.location.href =
      "mailto:" + CONTACT_EMAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    return;
  }
  window.open(url, "_blank", "noopener");
}