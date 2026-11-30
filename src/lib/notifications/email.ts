import "server-only";

import { SITE_NAME, SITE_URL } from "@/lib/constants";
import { formatBRL, formatBusinessDays } from "@/lib/format";
import { formatCPF, formatPhoneBR } from "@/lib/validation/checkout";
import type { OrderItemRow, OrderRow, ShippingAddress } from "@/types/database";

const RESEND_API_URL = "https://api.resend.com/emails";
const DEFAULT_FROM_EMAIL = "Aroma Seu <pedidos@aromaseu.com.br>";

function escapeHtml(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getBaseUrl(): string {
  return SITE_URL.replace(/\/+$/, "");
}

function formatPaymentMethodLabel(method: OrderRow["payment_method"]): string {
  if (method === "pix") return "Pix";
  if (method === "credit_card") return "Cartão de crédito";
  return "Mercado Pago";
}

function parseAddress(raw: OrderRow["shipping_address"]): ShippingAddress | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  return {
    cep: typeof obj.cep === "string" ? obj.cep : "",
    street: typeof obj.street === "string" ? obj.street : "",
    number: typeof obj.number === "string" ? obj.number : "",
    complement: typeof obj.complement === "string" ? obj.complement : null,
    neighborhood: typeof obj.neighborhood === "string" ? obj.neighborhood : "",
    city: typeof obj.city === "string" ? obj.city : "",
    state: typeof obj.state === "string" ? obj.state : "",
    reference: typeof obj.reference === "string" ? obj.reference : null,
  };
}

function formatAddressHtml(address: ShippingAddress | null): string {
  if (!address || !address.street) {
    return address?.cep ? `CEP ${escapeHtml(address.cep)} (Retirada)` : "Retirada";
  }

  const line1 = `${escapeHtml(address.street)}, ${escapeHtml(address.number)}${
    address.complement ? ` — ${escapeHtml(address.complement)}` : ""
  }`;
  const line2 = `${escapeHtml(address.neighborhood)} · ${escapeHtml(address.city)}/${escapeHtml(address.state)} · CEP ${escapeHtml(address.cep)}`;
  const ref = address.reference ? `<br/>Referência: ${escapeHtml(address.reference)}` : "";

  return `${line1}<br/>${line2}${ref}`;
}

function renderItemsRows(items: OrderItemRow[]): string {
  return items
    .map((item) => {
      const meta = [item.fragrance_name_snapshot, item.volume_label_snapshot]
        .filter(Boolean)
        .map((part) => escapeHtml(part))
        .join(" · ");

      return `
        <tr>
          <td style="padding:12px 0;border-bottom:1px solid #D8C9B5;color:#2D241F;font-size:14px;line-height:1.4;">
            <strong>${escapeHtml(item.product_name_snapshot)}</strong>
            ${meta ? `<div style="color:#655A51;font-size:12px;margin-top:2px;">${meta}</div>` : ""}
            <div style="color:#655A51;font-size:12px;margin-top:2px;">Qtd.: ${item.quantity}</div>
          </td>
          <td align="right" style="padding:12px 0;border-bottom:1px solid #D8C9B5;color:#2D241F;font-size:14px;white-space:nowrap;vertical-align:top;">
            ${escapeHtml(formatBRL(item.line_total_cents))}
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderFinancialSummary(order: OrderRow): string {
  const shippingLabel =
    order.shipping_cents === 0 ? "Grátis" : formatBRL(order.shipping_cents);

  return `
    <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:16px;font-size:14px;color:#2D241F;">
      <tr>
        <td style="padding:4px 0;color:#655A51;">Subtotal</td>
        <td align="right" style="padding:4px 0;">${escapeHtml(formatBRL(order.subtotal_cents))}</td>
      </tr>
      ${
        order.discount_cents > 0
          ? `
            <tr>
              <td style="padding:4px 0;color:#4E563D;">Desconto${order.coupon_code ? ` (${escapeHtml(order.coupon_code)})` : ""}</td>
              <td align="right" style="padding:4px 0;color:#4E563D;">− ${escapeHtml(formatBRL(order.discount_cents))}</td>
            </tr>
          `
          : ""
      }
      <tr>
        <td style="padding:4px 0;color:#655A51;">Entrega (${escapeHtml(order.shipping_method_name)})</td>
        <td align="right" style="padding:4px 0;">${escapeHtml(shippingLabel)}</td>
      </tr>
      <tr>
        <td style="padding:12px 0 0;border-top:1px solid #D8C9B5;font-size:16px;font-weight:600;">Total</td>
        <td align="right" style="padding:12px 0 0;border-top:1px solid #D8C9B5;font-size:16px;font-weight:600;">${escapeHtml(formatBRL(order.total_cents))}</td>
      </tr>
    </table>
  `;
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F3EEE5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2D241F;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F3EEE5;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#FAF7F1;border:1px solid #D8C9B5;">
            <tr>
              <td style="padding:28px 24px 20px;border-bottom:1px solid #D8C9B5;text-align:center;">
                <span style="font-family:Georgia,'Times New Roman',serif;font-size:24px;letter-spacing:0.06em;color:#2D241F;">
                  ${escapeHtml(SITE_NAME)}
                </span>
              </td>
            </tr>
            <tr>
              <td style="padding:28px 24px;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:18px 24px;border-top:1px solid #D8C9B5;text-align:center;font-size:12px;color:#655A51;">
                ${escapeHtml(SITE_NAME)} · Aromatizadores artesanais
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

async function sendResendEmail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    console.warn("[email] RESEND_API_KEY não configurada; envio de e-mail ignorado:", params.subject);
    return { sent: false, reason: "not_configured" };
  }

  const from = process.env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM_EMAIL;

  try {
    const response = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.error("[email] Falha no envio via Resend:", response.status, errorText);
      return { sent: false, reason: `http_${response.status}` };
    }

    return { sent: true };
  } catch (err) {
    console.error("[email] Erro de rede ao enviar via Resend:", err);
    return { sent: false, reason: "network_error" };
  }
}

export async function sendOrderConfirmationEmail(
  order: OrderRow,
  items: OrderItemRow[],
): Promise<{ sent: boolean; reason?: string }> {
  const firstName = order.customer_name.split(" ")[0] || order.customer_name;
  const orderUrl = `${getBaseUrl()}/pedido/${encodeURIComponent(order.order_number)}?token=${encodeURIComponent(order.access_token)}`;
  const address = parseAddress(order.shipping_address);

  const deliveryLine =
    order.estimated_delivery_days && order.estimated_delivery_days > 0
      ? `Prazo estimado: até ${formatBusinessDays(order.estimated_delivery_days)}`
      : null;

  const html = wrapEmailLayout(
    `Pedido ${order.order_number} confirmado`,
    `
      <p style="margin:0 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:0.14em;color:#4E563D;">
        Pagamento confirmado
      </p>
      <h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:400;line-height:1.25;color:#2D241F;">
        Obrigado pelo seu pedido, ${escapeHtml(firstName)}
      </h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#655A51;">
        Recebemos a confirmação do seu pagamento para o pedido <strong style="color:#2D241F;">${escapeHtml(order.order_number)}</strong>.
        Em breve iniciaremos o preparo artesanal dos seus itens.
      </p>

      <table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #D8C9B5;">
        ${renderItemsRows(items)}
      </table>

      ${renderFinancialSummary(order)}

      <div style="margin-top:24px;padding:16px;background-color:#F8F4ED;border:1px solid #D8C9B5;font-size:13px;line-height:1.6;color:#2D241F;">
        <div style="font-weight:600;margin-bottom:4px;">Entrega · ${escapeHtml(order.shipping_method_name)}</div>
        <div style="color:#655A51;">${formatAddressHtml(address)}</div>
        ${deliveryLine ? `<div style="margin-top:6px;color:#4E563D;">${escapeHtml(deliveryLine)}</div>` : ""}
      </div>

      <div style="margin-top:28px;text-align:center;">
        <a
          href="${escapeHtml(orderUrl)}"
          style="display:inline-block;padding:14px 28px;background-color:#4E563D;color:#FAF7F1;text-decoration:none;font-size:14px;font-weight:500;letter-spacing:0.04em;"
        >
          Acompanhar meu pedido
        </a>
      </div>
    `,
  );

  return sendResendEmail({
    to: order.customer_email,
    subject: `Pedido ${order.order_number} confirmado — ${SITE_NAME}`,
    html,
  });
}

export async function sendAdminNewOrderEmail(
  order: OrderRow,
  items: OrderItemRow[],
  stockConflictMessage?: string,
  fallbackAdminEmail?: string | null,
): Promise<{ sent: boolean; reason?: string }> {
  const adminEmail =
    process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || fallbackAdminEmail?.trim() || "";

  if (!adminEmail) {
    console.warn("[email] ADMIN_NOTIFICATION_EMAIL não configurado; alerta interno ignorado.");
    return { sent: false, reason: "admin_email_missing" };
  }

  const orderUrl = `${getBaseUrl()}/pedido/${encodeURIComponent(order.order_number)}?token=${encodeURIComponent(order.access_token)}`;
  const address = parseAddress(order.shipping_address);

  const conflictBlock = stockConflictMessage
    ? `
      <div style="margin:0 0 20px;padding:16px;background-color:#FAF7F1;border:2px solid #A96F50;color:#2D241F;font-size:14px;line-height:1.5;">
        <strong style="color:#A96F50;display:block;margin-bottom:6px;">
          ATENÇÃO: Ruptura de estoque em pedido pago
        </strong>
        ${escapeHtml(stockConflictMessage)}
      </div>
    `
    : "";

  const html = wrapEmailLayout(
    `Novo pedido pago ${order.order_number}`,
    `
      ${conflictBlock}
      <p style="margin:0 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:0.14em;color:#4E563D;">
        Novo pedido pago
      </p>
      <h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:400;color:#2D241F;">
        Pedido ${escapeHtml(order.order_number)} · ${escapeHtml(formatBRL(order.total_cents))}
      </h1>

      <div style="margin-bottom:20px;padding:14px 16px;background-color:#F8F4ED;border:1px solid #D8C9B5;font-size:13px;line-height:1.6;">
        <div><strong>Cliente:</strong> ${escapeHtml(order.customer_name)}</div>
        <div><strong>E-mail:</strong> ${escapeHtml(order.customer_email)}</div>
        <div><strong>WhatsApp/Tel.:</strong> ${escapeHtml(formatPhoneBR(order.customer_phone))}</div>
        <div><strong>CPF:</strong> ${escapeHtml(formatCPF(order.customer_cpf))}</div>
        <div><strong>Pagamento:</strong> ${escapeHtml(formatPaymentMethodLabel(order.payment_method))}</div>
      </div>

      <table width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #D8C9B5;">
        ${renderItemsRows(items)}
      </table>

      ${renderFinancialSummary(order)}

      <div style="margin-top:20px;padding:14px 16px;background-color:#F8F4ED;border:1px solid #D8C9B5;font-size:13px;line-height:1.6;">
        <div style="font-weight:600;margin-bottom:4px;">Entrega · ${escapeHtml(order.shipping_method_name)}</div>
        <div style="color:#655A51;">${formatAddressHtml(address)}</div>
        ${
          order.notes
            ? `<div style="margin-top:8px;color:#2D241F;"><strong>Observações:</strong> ${escapeHtml(order.notes)}</div>`
            : ""
        }
      </div>

      <div style="margin-top:24px;text-align:center;">
        <a
          href="${escapeHtml(orderUrl)}"
          style="display:inline-block;padding:12px 24px;background-color:#4E563D;color:#FAF7F1;text-decoration:none;font-size:14px;font-weight:500;"
        >
          Ver página do pedido
        </a>
      </div>
    `,
  );

  const subject = stockConflictMessage
    ? `[URGENTE — ESTOQUE] Pedido pago ${order.order_number} — ${SITE_NAME}`
    : `Novo pedido pago ${order.order_number} (${formatBRL(order.total_cents)}) — ${SITE_NAME}`;

  return sendResendEmail({ to: adminEmail, subject, html });
}

export async function sendOrderShippedEmail(
  order: OrderRow,
): Promise<{ sent: boolean; reason?: string }> {
  const firstName = order.customer_name.split(" ")[0] || order.customer_name;
  const orderUrl = `${getBaseUrl()}/pedido/${encodeURIComponent(order.order_number)}?token=${encodeURIComponent(order.access_token)}`;
  const address = parseAddress(order.shipping_address);
  const trackingCode = order.tracking_code?.trim() || null;

  const carrierLabel = [order.shipping_method_name, order.shipping_carrier]
    .filter(Boolean)
    .filter((v, idx, arr) => arr.indexOf(v) === idx)
    .join(" · ");

  const deliveryLine =
    order.estimated_delivery_days && order.estimated_delivery_days > 0
      ? `Prazo estimado na compra: até ${formatBusinessDays(order.estimated_delivery_days)}`
      : null;

  const trackingBlock = trackingCode
    ? `
      <div style="margin:20px 0;padding:18px 16px;background-color:#F8F4ED;border:1px solid #4E563D;text-align:center;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.16em;color:#655A51;margin-bottom:6px;">
          Código de rastreio
        </div>
        <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:20px;font-weight:600;letter-spacing:0.08em;color:#2D241F;">
          ${escapeHtml(trackingCode)}
        </div>
        ${
          carrierLabel
            ? `<div style="margin-top:6px;font-size:12px;color:#4E563D;">${escapeHtml(carrierLabel)}</div>`
            : ""
        }
      </div>
    `
    : "";

  const html = wrapEmailLayout(
    `Seu pedido ${order.order_number} foi enviado`,
    `
      <p style="margin:0 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:0.14em;color:#4E563D;">
        Pedido enviado
      </p>
      <h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:400;line-height:1.25;color:#2D241F;">
        Seus aromas estão a caminho, ${escapeHtml(firstName)}
      </h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#655A51;">
        O seu pedido <strong style="color:#2D241F;">${escapeHtml(order.order_number)}</strong> já foi despachado com todo cuidado pelo nosso ateliê.
      </p>

      ${trackingBlock}

      <div style="margin-top:20px;padding:16px;background-color:#F8F4ED;border:1px solid #D8C9B5;font-size:13px;line-height:1.6;color:#2D241F;">
        <div style="font-weight:600;margin-bottom:4px;">Destino · ${escapeHtml(order.shipping_method_name)}</div>
        <div style="color:#655A51;">${formatAddressHtml(address)}</div>
        ${deliveryLine ? `<div style="margin-top:6px;color:#4E563D;">${escapeHtml(deliveryLine)}</div>` : ""}
      </div>

      <div style="margin-top:28px;text-align:center;">
        <a
          href="${escapeHtml(orderUrl)}"
          style="display:inline-block;padding:14px 28px;background-color:#4E563D;color:#FAF7F1;text-decoration:none;font-size:14px;font-weight:500;letter-spacing:0.04em;"
        >
          Acompanhar meu pedido
        </a>
      </div>
    `,
  );

  return sendResendEmail({
    to: order.customer_email,
    subject: `Seu pedido ${order.order_number} foi enviado — ${SITE_NAME}`,
    html,
  });
}
