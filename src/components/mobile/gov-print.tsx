"use client";
// The numbers a government site gave for a bill or a challan, as they are printed on it (lib/gst-files.ts): the e-way bill number,
// and for an e-invoice its IRN, acknowledgement and signed QR code. Nothing is drawn while there is no number.
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { GovNum } from "@/lib/gst-files";

const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });

export function GovNumbers({ num, small = false }: { num?: GovNum | null; /** a thermal slip */ small?: boolean }) {
  const [src, setSrc] = useState(""), qr = num?.qr ?? "";
  useEffect(() => {
    if (!qr) return;
    let on = true;
    // A long text: the least error correction, or the squares become too small to scan from paper.
    QRCode.toDataURL(qr, { width: 720, margin: 2, errorCorrectionLevel: "L" }).then((u) => { if (on) setSrc(u); }).catch(() => undefined);
    return () => { on = false; };
  }, [qr]);
  if (!num) return null;
  const size = small ? "42mm" : "36mm";
  return (
    <div className={`mt-2 ${small ? "" : "flex items-start justify-between gap-3"}`}>
      <div className="min-w-0">
        {num.ewb && <p>E-way bill no: <b className="whitespace-nowrap">{num.ewb.replace(/(\d{4})(?=\d)/g, "$1 ")}</b>{num.ewbTill ? ` · valid till ${day(num.ewbTill)}` : ""}</p>}
        {num.irn && <p className="break-all">IRN: <b className="font-mono">{num.irn}</b></p>}
        {num.ack && <p>Ack no: <b>{num.ack}</b>{num.ackAt ? ` · ${day(num.ackAt)}` : ""}</p>}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn here from the site's own text; must print */}
      {qr && src && <img src={src} alt="E-invoice QR" style={{ width: size, height: size, margin: small ? "2mm auto 0" : 0, display: "block", flexShrink: 0 }} />}
    </div>
  );
}
