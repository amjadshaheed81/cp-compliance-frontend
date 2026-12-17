// FullCalendar 7 setup shared by every month calendar in the app.
// v7 ships plugins and themes inside @fullcalendar/react; the classic theme keeps the v6 look.
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import "@fullcalendar/react/themes/classic/palette.css";
import "./fullCalendar.css";
import classicThemePlugin from "@fullcalendar/react/themes/classic";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import interactionPlugin from "@fullcalendar/react/interaction";

export { dayGridPlugin, interactionPlugin };

// v6 showed this toolbar by default; v7 shows none unless asked.
export const calendarDefaults = {
  headerToolbar: { start: "title", end: "today prev,next" },
  // Events are drawn by eventContent as coloured badges on a plain cell.
  eventColor: "#ffffff",
  eventContrastColor: "#212529",
  eventClass: "cafm-cal-event",
};

export const withTheme = (plugins) => [...plugins, classicThemePlugin];
