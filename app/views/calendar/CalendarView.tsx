"use client";

import { parseAsStringLiteral, useQueryState } from "nuqs";
import { calendarViews } from "../../../lib/search-params";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Course } from "../../../lib/courses";
import type { CourseActivity, CourseGradebook } from "../../../lib/firebase-classroom-client";
import { DAY_END_HOUR, DAY_START_HOUR, shiftDate, stepDate } from "../../../lib/planner";
import type { CalendarView as View, PlannerItem } from "../../../lib/planner";
import { getSantiagoDateISO, getSantiagoMinutes } from "../../../lib/portal-utils";
import {
  CALENDAR_SIDE_KEY,
  CALENDAR_VIEW_KEY,
  VIEWS,
  draftFor,
  draftOf,
  rangeTitle,
  initialCalendarView,
  initialSideOpen,
  rectOf,
  storeCalendarSetting,
  useCompactViewport,
} from "./calendar-constants";
import type { AnchorRect, BlockDraft } from "./calendar-constants";
import { useBlockActions, useCalendarData, useShortcutKeys } from "./calendar-hooks";
import { BlockDialog } from "./BlockDialog";
import { DeleteBlockDialog, ShortcutsPopover } from "./CalendarDialogs";
import { CalendarHeader, CalendarToolbar } from "./CalendarHeader";
import { CalendarPopover } from "./CalendarPopover";
import { CalendarSide, CourseFilters, Upcoming } from "./CalendarSide";
import { CalendarStage } from "./CalendarStage";
import { ItemPeek } from "./ItemPeek";
import { MiniMonth } from "./MiniMonth";
import type { PendingRange } from "./PlannerColumn";
import { QuickCreate } from "./QuickCreate";

const EMPTY_RANGE: string[] = [];

function defaultHourFor(day: string, today: string): number {
  return day === today
    ? Math.min(Math.max(Math.ceil(getSantiagoMinutes() / 60), DAY_START_HOUR), DAY_END_HOUR - 1)
    : 9;
}

export function CalendarView({
  courses,
  gradebooks,
  activity,
  openCourse,
}: {
  courses: Course[];
  gradebooks: CourseGradebook[];
  activity: CourseActivity[];
  openCourse: (course: Course) => void;
}) {
  const today = getSantiagoDateISO();
  const [storedView] = useState<View>(initialCalendarView);
  const [urlView, setUrlView] = useQueryState("modo", parseAsStringLiteral(calendarViews));
  const view = urlView ?? storedView;
  const [date, setDate] = useState(today);
  const [direction, setDirection] = useState(0);
  const [hidden, setHidden] = useState<string[]>([]);
  const [draft, setDraft] = useState<BlockDraft | null>(null);
  const [quick, setQuick] = useState<{ range: PendingRange; anchor: AnchorRect } | null>(null);
  const [peek, setPeek] = useState<{ item: PlannerItem; anchor: AnchorRect } | null>(null);
  const [picker, setPicker] = useState<AnchorRect | null>(null);
  const [shortcuts, setShortcuts] = useState<AnchorRect | null>(null);
  const [sideOpen, setSideOpen] = useState(initialSideOpen);
  const [pendingDelete, setPendingDelete] = useState<PlannerItem | null>(null);
  const [alert, setAlert] = useState("");
  const [notice, setNotice] = useState("");
  const shortcutsButton = useRef<HTMLButtonElement>(null);
  const compact = useCompactViewport();
  const dateRef = useRef(date);
  const viewRef = useRef(view);
  const compactRef = useRef(compact);

  useLayoutEffect(() => {
    dateRef.current = date;
    viewRef.current = view;
    compactRef.current = compact;
  }, [compact, date, view]);

  const hiddenCourses = useMemo(() => new Set(hidden), [hidden]);
  const { days, loadDays, loaded, items, marks, upcoming, byDay, tones, setCompleted } =
    useCalendarData({
      courses,
      gradebooks,
      activity,
      view,
      date,
      today,
      hidden: hiddenCourses,
      onError: setAlert,
    });
  const { reschedule, toggleDone, remove } = useBlockActions({
    onError: setAlert,
    onNotice: setNotice,
    setCompleted,
  });

  const peekCourse = peek?.item.courseId
    ? courses.find((course) => course.id === peek.item.courseId)
    : undefined;

  const goTo = useCallback((next: string) => {
    const current = dateRef.current;
    setDirection(next > current ? 1 : next < current ? -1 : 0);
    setDate(next);
    setAlert("");
  }, []);

  const step = useCallback(
    (sign: 1 | -1) => goTo(stepDate(viewRef.current, dateRef.current, sign)),
    [goTo]
  );

  const changeView = useCallback(
    (next: View) => {
      storeCalendarSetting(CALENDAR_VIEW_KEY, next);
      setDirection(0);
      void setUrlView(next);
    },
    [setUrlView]
  );

  const openDay = useCallback(
    (day: string) => {
      goTo(day);
      changeView("day");
    },
    [changeView, goTo]
  );

  const toggleSide = () => {
    storeCalendarSetting(CALENDAR_SIDE_KEY, sideOpen ? "closed" : "open");
    setSideOpen(!sideOpen);
  };

  const toggleCourse = useCallback(
    (courseId: string) =>
      setHidden((current) =>
        current.includes(courseId)
          ? current.filter((id) => id !== courseId)
          : [...current, courseId]
      ),
    []
  );

  const newBlock = useCallback(
    (day?: string) => {
      const targetDay = day ?? dateRef.current;
      const hour = defaultHourFor(targetDay, today);
      setDraft(draftFor(targetDay, hour * 60, Math.min(hour + 1, DAY_END_HOUR) * 60));
    },
    [today]
  );

  // Implements: REQ-CEO72-06
  const createAt = useCallback((day: string, start: number, end: number, anchor: AnchorRect) => {
    setPeek(null);

    if (compactRef.current) setDraft(draftFor(day, start, end));
    else setQuick({ range: { day, start, end }, anchor });
  }, []);

  const openItem = useCallback((item: PlannerItem, anchor: AnchorRect) => {
    if (item.source === "user_personal") setDraft(draftOf(item));
    else setPeek({ item, anchor });
  }, []);

  const editItem = useCallback((item: PlannerItem) => {
    setDraft(draftOf(item));
  }, []);

  const openUpcoming = useCallback(
    (item: PlannerItem, anchor: AnchorRect) => {
      setPicker(null);
      goTo(item.date);
      setPeek({ item, anchor });
    },
    [goTo]
  );

  const plan = useCallback(
    (item: PlannerItem) => {
      const day = item.date > today ? shiftDate(item.date, -1) : today;
      const hour = defaultHourFor(day, today);
      setPeek(null);
      setPicker(null);
      setDraft({
        ...draftFor(day, hour * 60, Math.min(hour + 1, DAY_END_HOUR) * 60),
        title: `Preparar ${item.title}`.slice(0, 120),
        courseId: item.courseId ?? "",
      });
    },
    [today]
  );

  const sideRange = view === "week" ? days : EMPTY_RANGE;

  useShortcutKeys((key) => {
    const option = VIEWS.find((entry) => entry.key === key);
    if (option) changeView(option.id);
    else if (key === "t") goTo(today);
    else if (key === "j") step(1);
    else if (key === "k") step(-1);
    else if (key === "c") newBlock();
    else if (key === "?" && shortcutsButton.current) setShortcuts(rectOf(shortcutsButton.current));
    else return false;
    return true;
  });

  return (
    <section className="planner" data-side={sideOpen ? "open" : "closed"} data-view={view}>
      <CalendarHeader
        loaded={loaded}
        onCreate={() => newBlock()}
        onShortcuts={setShortcuts}
        shortcutsRef={shortcutsButton}
      />

      {alert && (
        <p className="planner-alert" role="status">
          {alert}
        </p>
      )}
      <p className="sr-only" role="status">
        {notice}
      </p>

      <div className="planner-body">
        <CalendarToolbar
          onPicker={setPicker}
          onStep={step}
          onToday={() => goTo(today)}
          onToggleSide={toggleSide}
          onView={changeView}
          pickerOpen={picker !== null}
          sideOpen={sideOpen}
          title={rangeTitle(view, days, date, compact)}
          view={view}
        />
        <div className="planner-columns">
          <CalendarSide
            courses={courses}
            hidden={hiddenCourses}
            marks={marks}
            onOpenItem={openUpcoming}
            onPick={goTo}
            onPlan={plan}
            onToggleCourse={toggleCourse}
            range={sideRange}
            selected={date}
            showUpcoming={view !== "agenda"}
            today={today}
            upcoming={upcoming}
          />
          <CalendarStage
            byDay={byDay}
            date={date}
            days={days}
            direction={direction}
            items={items}
            loadDays={loadDays}
            loaded={loaded}
            onCreate={createAt}
            onEdit={editItem}
            onGoTo={goTo}
            onMove={reschedule}
            onNewBlock={newBlock}
            onOpenDay={openDay}
            onOpenItem={openItem}
            onRemove={setPendingDelete}
            onStep={step}
            onToggleDone={toggleDone}
            pending={quick?.range ?? null}
            today={today}
            tones={tones}
            view={view}
          />
        </div>
      </div>

      {quick && (
        <QuickCreate
          anchor={quick.anchor}
          courses={courses}
          key={`${quick.range.day}-${quick.range.start}-${quick.range.end}`}
          onClose={() => setQuick(null)}
          onMore={(values) => {
            setQuick(null);
            setDraft(values);
          }}
          range={quick.range}
        />
      )}

      {peek && (
        <ItemPeek
          anchor={peek.anchor}
          item={peek.item}
          onClose={() => setPeek(null)}
          onOpenCourse={peekCourse ? () => openCourse(peekCourse) : undefined}
          onPlan={() => plan(peek.item)}
        />
      )}

      {picker && (
        <CalendarPopover
          anchor={picker}
          className="planner-picker"
          label="Elegir fecha"
          onClose={() => setPicker(null)}
        >
          <MiniMonth
            marks={marks}
            onPick={(day) => {
              setPicker(null);
              goTo(day);
            }}
            range={sideRange}
            selected={date}
            today={today}
          />
          <Upcoming items={upcoming} onOpen={openUpcoming} onPlan={plan} />
          <CourseFilters courses={courses} hidden={hiddenCourses} onToggle={toggleCourse} />
        </CalendarPopover>
      )}

      {shortcuts && <ShortcutsPopover anchor={shortcuts} onClose={() => setShortcuts(null)} />}

      {draft && (
        <BlockDialog
          courses={courses}
          draft={draft}
          onClose={() => setDraft(null)}
          onFail={setAlert}
        />
      )}

      {pendingDelete && (
        <DeleteBlockDialog
          item={pendingDelete}
          onClose={() => setPendingDelete(null)}
          onConfirm={() => {
            setPendingDelete(null);
            void remove(pendingDelete);
          }}
        />
      )}
    </section>
  );
}
