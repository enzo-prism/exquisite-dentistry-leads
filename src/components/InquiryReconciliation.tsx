import { useMemo } from 'react'
import type { WebsiteReport } from './WebsiteData'

type Receipt = { received: string | null; formType?: string; acquisition?: boolean | null; channel: string; isTest?: boolean }
const pacific = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' })
const formGroups = new Map([['contact', 'website_contact'], ['veneers_contact', 'website_contact'], ['consultation_callback', 'callback_request'], ['insurance_benefits', 'website_other'], ['chatgpt_ads_consultation', 'paid_landing']])
const labels = new Map([['website_contact', 'Contact'], ['callback_request', 'Callback'], ['website_other', 'Other / benefits'], ['paid_landing', 'Paid ChatGPT landing'], ['unclassified', 'Unclassified']])

export function InquiryReconciliation({ leads, report }: { leads: Receipt[]; report: WebsiteReport | null }) {
  const ga = report?.ga4
  const window = ga?.window
  const rows = useMemo(() => {
    const groups = new Map<string, { day: string; form: string; receipts: number; eligible: number; unclassified: number; unknown: number; acceptedEvents: number; leadEvents: number }>()
    function group(day: string, form: string) {
      const key = day + ' ' + form
      const row = groups.get(key) ?? { day, form, receipts: 0, eligible: 0, unclassified: 0, unknown: 0, acceptedEvents: 0, leadEvents: 0 }
      groups.set(key, row)
      return row
    }
    if (!window) return []
    for (const lead of leads) {
      if (lead.isTest || !lead.received || !Number.isFinite(Date.parse(lead.received))) continue
      const day = pacific.format(new Date(lead.received))
      if (day < window.startDate || day > window.endDate) continue
      const row = group(day, formGroups.get(lead.formType || '') ?? 'unclassified')
      row.receipts++
      if (lead.acquisition === true) row.eligible++
      if (lead.acquisition == null) row.unclassified++
      if (lead.channel === 'Unknown') row.unknown++
    }
    for (const event of ga?.receiptEvents ?? []) {
      const row = group(event.day, event.form)
      if (event.event === 'generate_lead') row.leadEvents += event.count
      if (event.event === 'form_submission_accepted') row.acceptedEvents += event.count
    }
    return [...groups.values()].sort((a, b) => b.day.localeCompare(a.day) || a.form.localeCompare(b.form))
  }, [leads, ga?.receiptEvents, window])
  return <section className="rounded-xl border p-5" aria-label="Inquiry reconciliation">
    <h2 className="font-semibold">Inquiry reconciliation</h2>
    {ga?.status !== 'ok' || !window ? <p>Live comparison unavailable.</p> : <>
      <p className="my-2 text-sm">{window.startDate} through {window.endDate} Pacific. Formspree excludes tests, spam and reviewed vendor pitches. Older receipts can lack an eligibility flag.</p>
      {ga.receiptEvents == null && <p>GA4 form event details are unavailable.</p>}
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr>{['Date', 'Form', 'Receipts', 'Flagged leads', 'Eligibility unknown', 'Source unknown', 'GA4 accepted', 'GA4 leads'].map(label => <th scope="col" key={label} className="p-2">{label}</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr className="border-t" key={row.day + row.form}>{[row.day, labels.get(row.form) ?? row.form, row.receipts, row.eligible, row.unclassified, row.unknown, ga.receiptEvents && row.form !== 'paid_landing' ? row.acceptedEvents : '—', ga.receiptEvents && row.form !== 'paid_landing' ? row.leadEvents : '—'].map((value, i) => <td key={i} className="p-2">{value}</td>)}</tr>)}</tbody></table></div>
      {!rows.length && <p>No eligible comparison rows for this period.</p>}
      <p className="mt-2 text-sm">The paid ChatGPT landing is excluded from GA4. Verify office receipt, booking and attendance in the practice scheduling record. Office outcomes are currently unverified.</p></>}
  </section>
}
