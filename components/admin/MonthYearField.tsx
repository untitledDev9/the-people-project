const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * Month and year pickers (a native month input is plain text in Firefox and desktop Safari).
 * `value` stays a yyyy-mm-dd string for the API; picking a month or year stores the 1st.
 */
export function MonthYearField({ value, onChange, invalid }: { value: string; onChange: (value: string) => void; invalid?: boolean }) {
  const [year, month] = value.split("-").map(Number);
  const now = new Date().getFullYear();
  const first = Math.min(now - 10, year || now);
  const last = Math.max(now, year || now);
  const years = Array.from({ length: last - first + 1 }, (_, i) => last - i);
  const set = (y: number, m: number) => onChange(`${y}-${String(m).padStart(2, "0")}-01`);

  return (
    <div className="flex gap-2">
      <select value={month || ""} onChange={(e) => set(year || now, Number(e.target.value))} aria-label="Month" aria-invalid={invalid} className="field min-w-0 flex-[3]">
        {!month && <option value="" disabled>Month</option>}
        {MONTHS.map((name, i) => (
          <option key={name} value={i + 1}>{name}</option>
        ))}
      </select>
      <select value={year || ""} onChange={(e) => set(Number(e.target.value), month || 1)} aria-label="Year" aria-invalid={invalid} className="field min-w-0 flex-[2]">
        {!year && <option value="" disabled>Year</option>}
        {years.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
    </div>
  );
}
