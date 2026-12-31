import "server-only";

/** Placeholder support figures, used only while DASHBOARD_NO_API=true. */
export type SupportOverview = {
  days: { date: string; started: number; resolved: number }[];
  firstReplySeconds: number;
  handledByAi: number;
  contacts: number;
  waiting: { id: string; name: string; message: string; channel: string; waited: string }[];
  devices: { name: string; visitors: number }[];
  countries: { name: string; visitors: number }[];
  today: { label: string; value: number }[];
};

const STARTED = [11, 14, 9, 6, 5, 13, 16, 15, 18, 12, 7, 6, 15, 17, 21, 19, 14, 8, 9, 18, 20, 17, 22, 16, 9, 10, 19, 23, 21, 24];
const STILL_OPEN = [0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 2, 1, 0, 1, 2, 2, 3, 6];

export function getLocalOverview(now = new Date()): SupportOverview {
  return {
    days: STARTED.map((started, i) => ({
      date: new Date(now.getTime() - (STARTED.length - 1 - i) * 86_400_000).toISOString().slice(0, 10),
      started,
      resolved: started - STILL_OPEN[i]!,
    })),
    firstReplySeconds: 96,
    handledByAi: 38,
    contacts: 312,
    waiting: [
      { id: "1", name: "Tobi Adeyemi", message: "My order says delivered but nothing came", channel: "Website", waited: "2m" },
      { id: "2", name: "Lena Fischer", message: "Can I move to the yearly plan mid-month?", channel: "Mobile app", waited: "6m" },
      { id: "3", name: "Chidi Okafor", message: "The reset code is not reaching my email", channel: "Website", waited: "11m" },
      { id: "4", name: "Priya Nair", message: "Please send last month's invoice again", channel: "Email", waited: "24m" },
    ],
    devices: [{ name: "Mobile", visitors: 214 }, { name: "Desktop", visitors: 131 }, { name: "Tablet", visitors: 17 }],
    countries: [
      { name: "Nigeria", visitors: 148 }, { name: "Ghana", visitors: 62 }, { name: "United Kingdom", visitors: 51 },
      { name: "Germany", visitors: 39 }, { name: "Kenya", visitors: 34 },
    ],
    today: [{ label: "Replies sent", value: 67 }, { label: "Visitors", value: 41 }, { label: "New contacts", value: 9 }],
  };
}
