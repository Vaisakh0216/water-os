import { PageTitle, Table } from "@/components/ui";
import { api } from "@/lib/api";
import { getDict, pick } from "@/lib/i18n";

interface Message {
  id: string; providerRef: string | null; channel: "whatsapp" | "sms"; toPhone: string; template: string; body: string; status: "queued" | "sent" | "failed";
  createdAt: string; customer: string | null; customerAr: string | null;
}

export default async function MessagesPage() {
  const { lang, t } = await getDict();
  const rows = await api<Message[]>("/messages");
  const when = (s: string) => new Date(s).toLocaleString(lang === "ar" ? "ar-AE-u-nu-latn" : "en-AE", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dubai" });
  return (
    <>
      <PageTitle>{t.messages.title}</PageTitle>
      <p className="-mt-3 max-w-2xl text-mute">{t.messages.hint}</p>
      <p className="rounded-2xl bg-brand-soft px-4 py-3 text-sm font-medium text-brand-deep">{t.messages.devNote}</p>
      <section className="card">
        {rows.length === 0 ? <p className="text-mute">{t.messages.empty}</p> : (
          <Table head={[t.messages.when, t.messages.to, t.messages.message, t.messages.status]}>
            {rows.map((m) => (
              <tr key={m.id}>
                <td className="td text-xs whitespace-nowrap">{when(m.createdAt)}</td>
                <td className="td"><b className="block whitespace-nowrap">{m.customer ? pick(lang, m.customer, m.customerAr) : "—"}</b><span className="text-xs text-mute" dir="ltr">+{m.toPhone}</span></td>
                <td className="td"><span className="tag mb-1">{t.messages.templates[m.template] ?? m.template}</span><span className="block text-sm" dir="ltr">{m.body}</span></td>
                <td className="td">
                  {/* The development sender only logs, so don't claim the message reached a phone. */}
                  {m.status === "sent" && m.providerRef?.startsWith("dev-")
                    ? <span className="tag">{t.messages.demo}</span>
                    : <span className={`tag ${m.status === "sent" ? "bg-ok-soft text-ok" : m.status === "failed" ? "bg-bad-soft text-bad" : ""}`}>{t.messages.statuses[m.status]}</span>}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </section>
    </>
  );
}
