const STORAGE_KEY = "training-tracker-v1";
const DEFAULT_STORE = {
  version: 2,
  activeSession: null,
  sessions: [],
  bodyMetrics: []
};

const app = {
  plan: null,
  selectedWorkout: "A",
  selectedSessionId: null,
  store: loadStore(),
  restTicker: null
};

const dom = {};

document.addEventListener("DOMContentLoaded", () => {
  bindDom();
  bindStaticEvents();
  setTodayLabel();
  app.restTicker = setInterval(renderRestTimer, 1000);
  loadPlan();
});

function bindDom() {
  [
    "activeBanner",
    "armInput",
    "bodyMetricsDate",
    "bodyMetricsForm",
    "bodyMetricsList",
    "bodyMetricsNotes",
    "bodyMetricsSummary",
    "bodyweightInput",
    "cardioList",
    "chestInput",
    "clearHistoryBtn",
    "exerciseList",
    "exportBtn",
    "finishSessionBtn",
    "historyList",
    "hipsInput",
    "importInput",
    "loadError",
    "programName",
    "proteinSummary",
    "restAddBtn",
    "restDock",
    "restExercise",
    "restRestartBtn",
    "restSkipBtn",
    "restStatus",
    "restTarget",
    "restTime",
    "scheduleSummary",
    "sessionCount",
    "sessionNotes",
    "sessionStatus",
    "startSessionBtn",
    "thighInput",
    "todayLabel",
    "traineeSummary",
    "waistInput",
    "warmupList",
    "workoutAButton",
    "workoutBButton",
    "workoutMeta",
    "workoutName",
    "workoutTarget"
  ].forEach((id) => {
    dom[id] = document.getElementById(id);
  });
}

function bindStaticEvents() {
  document.querySelectorAll("[data-workout]").forEach((button) => {
    button.addEventListener("click", () => {
      app.selectedWorkout = button.dataset.workout;
      render();
    });
  });

  dom.startSessionBtn.addEventListener("click", handleStartSession);
  dom.finishSessionBtn.addEventListener("click", handleFinishSession);
  dom.exportBtn.addEventListener("click", exportHistory);
  dom.importInput.addEventListener("change", importHistory);
  dom.clearHistoryBtn.addEventListener("click", clearHistory);
  dom.restSkipBtn.addEventListener("click", handleRestSkip);
  dom.restAddBtn.addEventListener("click", handleRestAdd);
  dom.restRestartBtn.addEventListener("click", handleRestRestart);
  dom.bodyMetricsForm.addEventListener("submit", handleBodyMetricsSubmit);
  dom.sessionNotes.addEventListener("input", () => {
    const session = getSelectedActiveSession();
    if (!session) return;
    session.notes = dom.sessionNotes.value;
    saveStore();
    renderSessionStatus();
  });

  dom.bodyMetricsDate.value = localDateInputValue();
}

async function loadPlan() {
  try {
    const response = await fetch("PLAN.json", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`PLAN.json returned ${response.status}`);
    }

    app.plan = await response.json();
    if (!app.plan.workouts || !app.plan.workouts.A || !app.plan.workouts.B) {
      throw new Error("PLAN.json is missing workouts A and B");
    }

    if (app.store.activeSession) {
      app.selectedWorkout = app.store.activeSession.workoutKey || "A";
      ensureSessionShape(app.store.activeSession);
    }

    render();
  } catch (error) {
    dom.loadError.hidden = false;
    dom.loadError.textContent = `Could not load PLAN.json. Start a local server from this folder, then open the local URL. Details: ${error.message}`;
  }
}

function render() {
  if (!app.plan) return;
  renderProgramSummary();
  renderWorkoutSwitch();
  renderSessionStatus();
  renderWarmup();
  renderExercises();
  renderSidePanel();
  renderBodyMetrics();
  renderRestTimer();
}

function renderProgramSummary() {
  const trainee = app.plan.trainee || {};
  const nutrition = app.plan.nutrition || {};
  const schedule = app.plan.schedule || {};

  dom.programName.textContent = app.plan.program_name || "Training Tracker";
  dom.traineeSummary.textContent = [
    trainee.level,
    formatValue(trainee.bodyweight_kg, "kg"),
    formatValue(trainee.height_cm, "cm")
  ].filter(Boolean).join(" · ");

  dom.sessionCount.textContent = plural(app.store.sessions.length, "session");
  dom.scheduleSummary.textContent = schedule.days_per_week
    ? `${schedule.days_per_week} days/week`
    : "Manual";
  dom.proteinSummary.textContent = nutrition.protein_target_g_per_day
    ? `${formatRange(nutrition.protein_target_g_per_day)} g/day`
    : "Not set";
}

function renderWorkoutSwitch() {
  document.querySelectorAll("[data-workout]").forEach((button) => {
    const isActive = button.dataset.workout === app.selectedWorkout;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });
}

function renderSessionStatus() {
  const active = app.store.activeSession;
  const selectedActive = getSelectedActiveSession();
  const selectedName = getWorkout(app.selectedWorkout).name || `Workout ${app.selectedWorkout}`;

  dom.startSessionBtn.textContent = primaryActionLabel(active, selectedActive, selectedName);

  dom.finishSessionBtn.disabled = !selectedActive;
  dom.sessionNotes.disabled = !selectedActive;
  dom.sessionNotes.value = selectedActive ? selectedActive.notes || "" : "";

  if (!active) {
    dom.sessionStatus.textContent = "No active session";
    dom.activeBanner.hidden = true;
    renderRestTimer();
    return;
  }

  const started = formatDateTime(active.startedAt);
  dom.sessionStatus.textContent = `Workout ${active.workoutKey} started ${started}`;

  if (active.workoutKey === app.selectedWorkout) {
    dom.activeBanner.hidden = false;
    dom.activeBanner.textContent = `Logging Workout ${active.workoutKey}. Inputs save automatically.`;
  } else {
    dom.activeBanner.hidden = false;
    dom.activeBanner.textContent = `Workout ${active.workoutKey} is active. Switch back before logging or finishing it.`;
  }
}

function primaryActionLabel(active, selectedActive, selectedName) {
  if (!active) return `Start ${selectedName}`;
  if (!selectedActive) return `Return to Workout ${active.workoutKey}`;
  if (selectedActive.activeRest) return "Show Rest Timer";
  if (isSessionComplete(selectedActive)) return "Finish Workout";
  return "Next Set";
}

function renderWarmup() {
  const workout = getWorkout(app.selectedWorkout);
  const session = getSelectedActiveSession();
  const exercises = allExercises(workout);
  const disabledCount = exercises.filter((exercise) => exercise.disabled).length;
  dom.workoutMeta.textContent = `${activeExercises(workout).length} exercises${disabledCount ? ` · ${disabledCount} disabled` : ""}`;
  dom.workoutName.textContent = workout.name || `Workout ${app.selectedWorkout}`;
  const duration = app.plan.global_rules?.session_duration_minutes;
  dom.workoutTarget.textContent = duration ? `${formatRange(duration)} min` : "Manual";
  dom.warmupList.replaceChildren();

  workout.warmup.forEach((item, index) => {
    const row = document.createElement("label");
    row.className = "warmup-item";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.disabled = !session;
    checkbox.checked = Boolean(session?.warmup?.[index]);
    checkbox.addEventListener("change", () => {
      if (!session) return;
      session.warmup[index] = checkbox.checked;
      saveStore();
    });

    const content = document.createElement("div");
    const title = document.createElement("p");
    title.className = "warmup-title";
    title.textContent = item.exercise;

    const detail = document.createElement("p");
    detail.className = "detail-line";
    detail.textContent = describeWarmup(item);

    content.append(title, detail);
    row.append(checkbox, content);
    dom.warmupList.append(row);
  });
}

function renderExercises() {
  const workout = getWorkout(app.selectedWorkout);
  const session = getSelectedActiveSession();
  dom.exerciseList.replaceChildren();

  allExercises(workout).forEach((exercise) => {
    const disabled = Boolean(exercise.disabled);
    const key = exerciseKey(app.selectedWorkout, exercise);
    const exerciseLog = !disabled && (session?.exercises?.[key] || createExerciseLog(exercise));
    const card = document.createElement("article");
    card.className = "exercise-card";
    card.classList.toggle("disabled-exercise", disabled);
    card.dataset.exerciseKey = key;
    card.setAttribute("aria-disabled", String(disabled));

    const header = document.createElement("div");
    header.className = "exercise-header";

    const titleWrap = document.createElement("div");
    titleWrap.className = "exercise-title-wrap";
    const identity = document.createElement("div");
    identity.className = "exercise-identity";
    const titleBlock = document.createElement("div");
    titleBlock.className = "exercise-title-block";
    const title = document.createElement("h3");
    title.className = "exercise-title";
    title.textContent = `${exercise.order}. ${exercise.exercise}`;

    const targetWrap = document.createElement("div");
    targetWrap.className = "exercise-targets";
    if (disabled) {
      targetWrap.append(chip("Disabled", "disabled"));
    }
    targetWrap.append(
      chip(describeMainTarget(exercise)),
      chip(`Rest ${formatRange(exercise.rest_seconds)}s`, "warm")
    );
    const baseLoad = describeBaseLoad(exercise);
    if (baseLoad) {
      targetWrap.append(chip(baseLoad));
    }
    if (exercise.equipment) {
      targetWrap.append(chip(exercise.equipment));
    }
    if (exercise.strength_level?.standards_url) {
      targetWrap.append(linkChip("Standards", exercise.strength_level.standards_url));
    }

    titleBlock.append(title, targetWrap);
    identity.append(renderExerciseIcon(exercise), titleBlock);
    titleWrap.append(identity);

    const hint = document.createElement("span");
    hint.className = "hint-pill";
    hint.classList.toggle("disabled", disabled);
    hint.textContent = disabled ? "Disabled" : session ? completionText(exerciseLog) : "Plan";

    header.append(titleWrap, hint);

    const body = document.createElement("div");
    body.className = "exercise-body";

    const previous = disabled ? null : latestExerciseHistory(exercise.exercise);
    if (previous) {
      const previousBox = document.createElement("div");
      previousBox.className = "previous-box";
      previousBox.textContent = `Previous: ${formatSessionDate(previous.session.startedAt)} · ${formatSetSummary(previous.log.sets, exercise)}`;
      body.append(previousBox);
    }

    if (disabled) {
      body.append(renderDisabledExerciseNotice());
    } else if (session) {
      body.append(renderExerciseControls(exercise, exerciseLog, Boolean(previous)));
      body.append(renderSetsTable(exercise, exerciseLog, true));
    } else {
      body.append(renderPlanSummary(exercise));
    }

    if (exercise.notes) {
      body.append(renderExerciseNotes(exercise));
    }

    if (!disabled && session && shouldShowProgression(exercise, exerciseLog)) {
      const progression = document.createElement("div");
      progression.className = "progression-box";
      progression.textContent = "Ready to increase next time.";
      body.append(progression);
    }

    card.append(header, body);
    dom.exerciseList.append(card);
  });
}

function renderDisabledExerciseNotice() {
  const notice = document.createElement("div");
  notice.className = "disabled-exercise-notice";
  notice.textContent = "Disabled · not included in workout sessions or progress tracking.";
  return notice;
}

function renderExerciseControls(exercise, exerciseLog, hasPrevious) {
  const controls = document.createElement("div");
  controls.className = "exercise-controls";
  const step = workStep(exercise);

  controls.append(
    actionGroup("History", [
      actionButton("Use previous", () => applyPreviousExerciseValues(exercise, exerciseLog), !hasPrevious)
    ]),
    actionGroup("Load", [
      actionButton("-2.5", () => adjustExerciseWeight(exercise, exerciseLog, -2.5)),
      actionButton("+1.25", () => adjustExerciseWeight(exercise, exerciseLog, 1.25)),
      actionButton("+2.5", () => adjustExerciseWeight(exercise, exerciseLog, 2.5)),
      actionButton("+5", () => adjustExerciseWeight(exercise, exerciseLog, 5))
    ]),
    actionGroup(workFieldLabel(exercise), [
      actionButton(workDeltaLabel(exercise, -step), () => adjustExerciseWork(exercise, exerciseLog, -step)),
      actionButton(workDeltaLabel(exercise, step), () => adjustExerciseWork(exercise, exerciseLog, step))
    ]),
    actionGroup("Sets", [
      actionButton("Copy set 1", () => copyFirstSetAcrossExercise(exercise, exerciseLog)),
      actionButton(allSetsCompleted(exerciseLog) ? "Undo all" : "Done all", () => toggleAllSetsDone(exercise, exerciseLog))
    ])
  );

  return controls;
}

function renderPlanSummary(exercise) {
  const summary = document.createElement("div");
  summary.className = "plan-summary";

  const target = document.createElement("strong");
  target.textContent = describeMainTarget(exercise);
  summary.append(target);

  const load = plannedLoadSummary(exercise);
  if (load) {
    const loadText = document.createElement("span");
    loadText.textContent = load;
    summary.append(loadText);
  }

  const rest = document.createElement("span");
  rest.textContent = `Rest ${formatRange(exercise.rest_seconds)}s`;
  summary.append(rest);

  return summary;
}

function renderExerciseNotes(exercise) {
  const notes = document.createElement("details");
  notes.className = "notes-details";
  const summary = document.createElement("summary");
  summary.textContent = "Notes";
  const noteText = document.createElement("p");
  noteText.textContent = exercise.notes;
  notes.append(summary, noteText);
  return notes;
}

function renderExerciseIcon(exercise) {
  const strengthLevel = exercise.strength_level || {};
  const wrapper = document.createElement(strengthLevel.standards_url ? "a" : "div");
  wrapper.className = "exercise-icon";
  wrapper.setAttribute("aria-label", strengthLevel.standards_url ? `${exercise.exercise} standards` : `${exercise.exercise} icon`);

  if (strengthLevel.standards_url) {
    wrapper.href = strengthLevel.standards_url;
    wrapper.target = "_blank";
    wrapper.rel = "noreferrer";
  }

  const fallback = document.createElement("span");
  fallback.textContent = exerciseInitials(exercise.exercise);

  if (strengthLevel.icon_url) {
    const image = document.createElement("img");
    image.src = strengthLevel.icon_url;
    image.alt = "";
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    image.addEventListener("error", () => {
      wrapper.classList.add("image-failed");
    });
    wrapper.append(image);
  } else {
    wrapper.classList.add("image-failed");
  }

  wrapper.append(fallback);
  return wrapper;
}

function renderSetsTable(exercise, exerciseLog, enabled) {
  const sets = document.createElement("div");
  sets.className = exercise.load_tracking ? "sets-table has-load-total" : "sets-table";
  sets.append(renderSetsHeader(exercise));
  exerciseLog.sets.forEach((set, index) => {
    sets.append(renderSetRow(exercise, exerciseLog, set, index, enabled));
  });
  return sets;
}

function renderSetsHeader(exercise) {
  const header = document.createElement("div");
  header.className = "set-grid-header";
  header.append(
    setHeaderCell("Set"),
    setHeaderCell(loadFieldLabel(exercise))
  );

  if (exercise.load_tracking) {
    header.append(setHeaderCell(loadTotalLabel(exercise)));
  }

  header.append(
    setHeaderCell(workFieldLabel(exercise)),
    setHeaderCell("Done")
  );
  return header;
}

function setHeaderCell(text) {
  const cell = document.createElement("span");
  cell.className = "set-column-heading";
  cell.textContent = text;
  return cell;
}

function renderSetRow(exercise, exerciseLog, set, index, enabled) {
  const row = document.createElement("div");
  row.className = exercise.load_tracking ? "set-row has-load-total" : "set-row";
  row.classList.toggle("completed", Boolean(set.completed));
  row.dataset.setIndex = String(index);

  const number = document.createElement("div");
  number.className = "set-number";
  number.textContent = index + 1;

  let totalCell = null;
  const syncTotalCell = () => {
    if (totalCell) {
      updateLoadTotalCell(totalCell, exercise, set);
    }
  };

  const weightField = numberField(loadFieldLabel(exercise), "kg", set.weight, enabled, (value) => {
    set.weight = value;
    set.unit = "kg";
    syncTotalCell();
    persistAndRefreshExercise(exercise, exerciseLog, false);
  }, { hideLabel: true });
  weightField.classList.add("weight-field");
  if (exercise.load_tracking) {
    totalCell = renderLoadTotalCell(exercise, set);
  }

  const workField = numberField(workFieldLabel(exercise), workFieldPlaceholder(exercise), workValue(set, exercise), enabled, (value) => {
    if (isDurationExercise(exercise)) {
      set.duration = value;
    } else {
      set.reps = value;
    }
    persistAndRefreshExercise(exercise, exerciseLog, false);
  }, { hideLabel: true });
  workField.classList.add("work-field");

  const done = document.createElement("label");
  done.className = "done-field";
  done.title = "Done";
  const doneInput = document.createElement("input");
  doneInput.type = "checkbox";
  doneInput.checked = Boolean(set.completed);
  doneInput.disabled = !enabled;
  doneInput.setAttribute("aria-label", `Set ${index + 1} done`);
  doneInput.addEventListener("change", () => {
    const session = getSelectedActiveSession();
    if (!session) return;

    set.completed = doneInput.checked;
    if (set.completed) {
      set.completedAt = new Date().toISOString();
      startRestTimer(exercise, exerciseLog, set, index);
      return;
    }

    set.completedAt = "";
    set.rest = null;
    clearRestForSet(session, exerciseKey(app.selectedWorkout, exercise), index);
    persistAndRefreshExercise(exercise, exerciseLog);
    renderRestTimer();
    renderSessionStatus();
  });
  done.append(doneInput);

  const restSummary = restSummaryForSet(exercise, set, index);
  let restSummaryElement = null;
  if (restSummary) {
    restSummaryElement = document.createElement("span");
    restSummaryElement.className = "set-rest-summary";
    restSummaryElement.textContent = restSummary;
  }

  row.append(number, weightField);
  if (totalCell) {
    row.append(totalCell);
  }
  row.append(workField, done);
  if (restSummaryElement) {
    row.append(restSummaryElement);
  }
  return row;
}

function renderLoadTotalCell(exercise, set) {
  const cell = document.createElement("div");
  cell.className = "load-total-cell";
  updateLoadTotalCell(cell, exercise, set);
  return cell;
}

function updateLoadTotalCell(cell, exercise, set) {
  cell.replaceChildren();

  const total = totalLoadValue(exercise, set);
  if (total === null) {
    cell.removeAttribute("title");
    cell.removeAttribute("aria-label");
    const empty = document.createElement("span");
    empty.className = "load-total-empty";
    empty.textContent = "Enter load";
    cell.append(empty);
    return;
  }

  const value = document.createElement("strong");
  value.textContent = `${formatTrainingNumber(total)} kg`;
  const math = loadMathSummary(exercise, set);
  cell.title = math ? `${formatTrainingNumber(total)} kg total: ${math}` : `${formatTrainingNumber(total)} kg total`;
  cell.setAttribute("aria-label", cell.title);
  cell.append(value);
}

function renderSidePanel() {
  renderHistory();
  renderCardio();
}

function renderBodyMetrics() {
  const metrics = sortedBodyMetrics();
  const latestWeight = metrics.find((metric) => hasMetricValue(metric.bodyweight_kg));
  const average = bodyweightAverage(metrics, 7);
  const latest = metrics[0];

  dom.bodyMetricsSummary.replaceChildren(
    metricSummaryCard("Latest weight", latestWeight ? `${formatTrainingNumber(latestWeight.bodyweight_kg)} kg` : "—", latestWeight ? formatMetricDate(latestWeight.date) : "No weight logged"),
    metricSummaryCard("7-day average", average === null ? "—" : `${formatTrainingNumber(average)} kg`, average === null ? "Log a recent weight" : "Based on recent entries"),
    metricSummaryCard("Latest check-in", latest ? formatMetricDate(latest.date) : "—", latest ? measurementSummary(latest) : "No measurements yet")
  );

  dom.bodyMetricsList.replaceChildren();
  if (!metrics.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No body progress entries yet.";
    dom.bodyMetricsList.append(empty);
    return;
  }

  const heading = document.createElement("div");
  heading.className = "metrics-list-heading";
  const title = document.createElement("strong");
  title.textContent = "Recent check-ins";
  const hint = document.createElement("span");
  hint.textContent = `${metrics.length} recorded`;
  heading.append(title, hint);
  dom.bodyMetricsList.append(heading);

  metrics.slice(0, 8).forEach((metric) => {
    const row = document.createElement("div");
    row.className = "body-metric-row";

    const content = document.createElement("div");
    const date = document.createElement("strong");
    date.textContent = formatMetricDate(metric.date);
    const values = document.createElement("p");
    values.className = "detail-line";
    values.textContent = formatMetricEntry(metric);
    content.append(date, values);

    if (metric.notes) {
      const notes = document.createElement("p");
      notes.className = "metric-note";
      notes.textContent = metric.notes;
      content.append(notes);
    }

    const remove = document.createElement("button");
    remove.className = "secondary-button quick-action metric-delete";
    remove.type = "button";
    remove.textContent = "Delete";
    remove.addEventListener("click", () => deleteBodyMetric(metric.id));

    row.append(content, remove);
    dom.bodyMetricsList.append(row);
  });
}

function metricSummaryCard(label, value, detail) {
  const card = document.createElement("div");
  card.className = "metric-summary-card";

  const labelElement = document.createElement("span");
  labelElement.className = "metric-label";
  labelElement.textContent = label;

  const valueElement = document.createElement("strong");
  valueElement.textContent = value;

  const detailElement = document.createElement("span");
  detailElement.className = "detail-line";
  detailElement.textContent = detail;

  card.append(labelElement, valueElement, detailElement);
  return card;
}

function handleBodyMetricsSubmit(event) {
  event.preventDefault();

  const metric = {
    id: `metric-${Date.now()}`,
    date: dom.bodyMetricsDate.value || localDateInputValue(),
    bodyweight_kg: optionalMetricNumber(dom.bodyweightInput.value),
    waist_cm: optionalMetricNumber(dom.waistInput.value),
    chest_cm: optionalMetricNumber(dom.chestInput.value),
    arm_cm: optionalMetricNumber(dom.armInput.value),
    thigh_cm: optionalMetricNumber(dom.thighInput.value),
    hips_cm: optionalMetricNumber(dom.hipsInput.value),
    notes: dom.bodyMetricsNotes.value.trim(),
    createdAt: new Date().toISOString()
  };

  if (!Object.values(metric).some((value) => typeof value === "number" && Number.isFinite(value))) {
    alert("Enter at least a bodyweight or one body measurement.");
    return;
  }

  app.store.bodyMetrics.push(metric);
  saveStore();
  dom.bodyMetricsForm.reset();
  dom.bodyMetricsDate.value = localDateInputValue();
  renderBodyMetrics();
}

function deleteBodyMetric(id) {
  const metric = app.store.bodyMetrics.find((entry) => entry.id === id);
  if (!metric) return;
  if (!confirm(`Delete the ${formatMetricDate(metric.date)} body progress entry?`)) return;

  app.store.bodyMetrics = app.store.bodyMetrics.filter((entry) => entry.id !== id);
  saveStore();
  renderBodyMetrics();
}

function sortedBodyMetrics() {
  return [...(app.store.bodyMetrics || [])].sort((a, b) => {
    const dateDifference = metricDateTimestamp(b.date) - metricDateTimestamp(a.date);
    return dateDifference || String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
}

function bodyweightAverage(metrics, days) {
  const today = metricDateTimestamp(localDateInputValue());
  const earliest = today - ((days - 1) * 24 * 60 * 60 * 1000);
  const weights = metrics
    .filter((metric) => hasMetricValue(metric.bodyweight_kg))
    .filter((metric) => {
      const timestamp = metricDateTimestamp(metric.date);
      return timestamp >= earliest && timestamp <= today;
    })
    .map((metric) => Number(metric.bodyweight_kg));

  if (!weights.length) return null;
  return weights.reduce((sum, weight) => sum + weight, 0) / weights.length;
}

function measurementSummary(metric) {
  const measurements = [
    metric.waist_cm ? `Waist ${formatTrainingNumber(metric.waist_cm)} cm` : "",
    metric.chest_cm ? `Chest ${formatTrainingNumber(metric.chest_cm)} cm` : "",
    metric.arm_cm ? `Arm ${formatTrainingNumber(metric.arm_cm)} cm` : "",
    metric.thigh_cm ? `Thigh ${formatTrainingNumber(metric.thigh_cm)} cm` : "",
    metric.hips_cm ? `Hips ${formatTrainingNumber(metric.hips_cm)} cm` : ""
  ].filter(Boolean);

  return measurements.length ? measurements.join(" · ") : "Weight only";
}

function formatMetricEntry(metric) {
  const values = [];
  if (hasMetricValue(metric.bodyweight_kg)) values.push(`Weight ${formatTrainingNumber(metric.bodyweight_kg)} kg`);
  if (metric.waist_cm) values.push(`Waist ${formatTrainingNumber(metric.waist_cm)} cm`);
  if (metric.chest_cm) values.push(`Chest ${formatTrainingNumber(metric.chest_cm)} cm`);
  if (metric.arm_cm) values.push(`Arm ${formatTrainingNumber(metric.arm_cm)} cm`);
  if (metric.thigh_cm) values.push(`Thigh ${formatTrainingNumber(metric.thigh_cm)} cm`);
  if (metric.hips_cm) values.push(`Hips ${formatTrainingNumber(metric.hips_cm)} cm`);
  return values.join(" · ");
}

function optionalMetricNumber(value) {
  if (value === undefined || value === null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function hasMetricValue(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function localDateInputValue(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function metricDateTimestamp(value) {
  if (!value) return 0;
  const date = new Date(`${value}T12:00:00`);
  return date.getTime();
}

function formatMetricDate(value) {
  if (!value) return "Unknown date";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric"
  }).format(new Date(`${value}T12:00:00`));
}

function renderHistory() {
  dom.historyList.replaceChildren();
  const sessions = [...app.store.sessions].reverse();

  if (!sessions.length) {
    app.selectedSessionId = null;
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No completed sessions yet.";
    dom.historyList.append(empty);
    return;
  }

  if (!selectedHistorySession()) {
    app.selectedSessionId = sessions[0].id;
  }

  const list = document.createElement("div");
  list.className = "history-session-list";

  sessions.forEach((session) => {
    const item = document.createElement("button");
    item.className = "history-item history-button";
    item.type = "button";
    item.classList.toggle("active", session.id === app.selectedSessionId);
    item.addEventListener("click", () => {
      app.selectedSessionId = session.id;
      renderHistory();
    });

    const title = document.createElement("strong");
    title.textContent = `Workout ${session.workoutKey}`;
    const detail = document.createElement("p");
    detail.className = "detail-line";
    detail.textContent = [
      formatSessionDate(session.startedAt),
      countCompletedSets(session) ? `${countCompletedSets(session)} sets` : "",
      sessionDurationSummary(session)
    ].filter(Boolean).join(" · ");
    item.append(title, detail);
    list.append(item);
  });

  dom.historyList.append(list, renderSelectedHistorySession());
}

function selectedHistorySession() {
  return app.store.sessions.find((session) => session.id === app.selectedSessionId) || null;
}

function latestSession() {
  return app.store.sessions[app.store.sessions.length - 1] || null;
}

function renderSelectedHistorySession() {
  const session = selectedHistorySession();
  const detail = document.createElement("div");
  detail.className = "history-detail";

  if (!session) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "Select a completed session.";
    detail.append(empty);
    return detail;
  }

  const heading = document.createElement("div");
  heading.className = "history-detail-heading";
  const title = document.createElement("strong");
  title.textContent = `Workout ${session.workoutKey}`;
  const meta = document.createElement("span");
  meta.textContent = [
    formatDateTime(session.startedAt),
    countCompletedSets(session) ? `${countCompletedSets(session)} sets` : "",
    sessionDurationSummary(session)
  ].filter(Boolean).join(" · ");
  heading.append(title, meta);
  detail.append(heading);

  const exercises = Object.values(session.exercises || {})
    .sort((a, b) => Number(a.order || 0) - Number(b.order || 0));

  exercises.forEach((log) => {
    const exercise = planExerciseForLog(session, log);
    const row = document.createElement("div");
    row.className = "history-exercise";

    const name = document.createElement("strong");
    name.textContent = log.exercise || exercise.exercise || "Exercise";

    const summary = document.createElement("p");
    summary.className = "detail-line";
    summary.textContent = formatSetSummary(log.sets || [], exercise);

    row.append(name, summary);
    detail.append(row);
  });

  if (session.notes) {
    const notes = document.createElement("p");
    notes.className = "history-notes";
    notes.textContent = session.notes;
    detail.append(notes);
  }

  return detail;
}

function renderCardio() {
  dom.cardioList.replaceChildren();
  const options = app.plan.cardio_optional?.options || [];

  if (!options.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No cardio options listed.";
    dom.cardioList.append(empty);
    return;
  }

  options.forEach((option) => {
    const item = document.createElement("div");
    item.className = "cardio-item";
    const title = document.createElement("strong");
    title.textContent = option.exercise;
    const detail = document.createElement("p");
    detail.className = "detail-line";
    detail.textContent = describeCardio(option);
    item.append(title, detail);
    dom.cardioList.append(item);
  });
}

function scrollToNextSet() {
  const session = getSelectedActiveSession();
  if (!session) return false;

  const next = findNextIncompleteSet(session);
  if (!next) return false;

  const card = dom.exerciseList.querySelector(`[data-exercise-key="${escapeCssValue(next.exerciseKey)}"]`);
  const row = card?.querySelector(`[data-set-index="${next.setIndex}"]`);
  const target = row || card;
  if (!target) return false;

  target.scrollIntoView({ behavior: "smooth", block: "center" });
  highlightExerciseCard(card);
  return true;
}

function scrollToRestTimer() {
  if (dom.restDock.hidden) {
    renderRestTimer();
  }
  dom.restDock.scrollIntoView({ behavior: "smooth", block: "end" });
  dom.restDock.classList.add("pulse");
  window.setTimeout(() => dom.restDock.classList.remove("pulse"), 900);
}

function highlightExerciseCard(card) {
  if (!card) return;
  card.classList.remove("focus-pulse");
  void card.offsetWidth;
  card.classList.add("focus-pulse");
  window.setTimeout(() => card.classList.remove("focus-pulse"), 1100);
}

function findNextIncompleteSet(session) {
  const workout = getWorkout(session.workoutKey);
  for (const exercise of activeExercises(workout)) {
    const key = exerciseKey(session.workoutKey, exercise);
    const log = session.exercises?.[key];
    const setIndex = log?.sets?.findIndex((set) => !set.completed) ?? -1;
    if (setIndex >= 0) {
      return { exerciseKey: key, setIndex };
    }
  }
  return null;
}

function handleStartSession() {
  const active = app.store.activeSession;
  if (active) {
    handlePrimaryActiveSessionAction(active);
    return;
  }

  app.store.activeSession = createSession(app.selectedWorkout);
  saveStore();
  render();
  requestAnimationFrame(scrollToNextSet);
}

function handlePrimaryActiveSessionAction(active) {
  if (active.workoutKey !== app.selectedWorkout) {
    app.selectedWorkout = active.workoutKey;
    render();
    requestAnimationFrame(scrollToNextSet);
    return;
  }

  const session = getSelectedActiveSession();
  if (!session) return;

  if (session.activeRest) {
    scrollToRestTimer();
    return;
  }

  if (isSessionComplete(session)) {
    handleFinishSession();
    return;
  }

  scrollToNextSet();
}

function handleFinishSession() {
  const session = getSelectedActiveSession();
  if (!session) return;

  finalizeActiveRest(session);
  session.completedAt = new Date().toISOString();
  app.store.sessions.push(session);
  app.selectedSessionId = session.id;
  app.store.activeSession = null;
  saveStore();
  render();
}

function handleRestSkip() {
  const session = app.store.activeSession;
  if (!session?.activeRest) return;

  finalizeActiveRest(session);
  saveStore();
  render();
}

function handleRestAdd() {
  const session = app.store.activeSession;
  if (!session?.activeRest) return;

  session.activeRest.extraSeconds = Number(session.activeRest.extraSeconds || 0) + 30;
  syncActiveRestToSet(session);
  saveStore();
  renderRestTimer();
}

function handleRestRestart() {
  const session = app.store.activeSession;
  if (!session?.activeRest) return;

  session.activeRest.startedAt = new Date().toISOString();
  session.activeRest.extraSeconds = 0;
  syncActiveRestToSet(session);
  saveStore();
  renderExercises();
  renderRestTimer();
}

function exportHistory() {
  const payload = JSON.stringify(app.store, null, 2);
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `training-history-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function importHistory(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      const imported = normalizeStore(JSON.parse(String(reader.result)));
      if (!confirm("Import and merge this training history and body progress into local storage?")) {
        return;
      }
      mergeImportedStore(imported);
      saveStore();
      if (app.store.activeSession) {
        app.selectedWorkout = app.store.activeSession.workoutKey;
      }
      app.selectedSessionId = latestSession()?.id || null;
      render();
    } catch (error) {
      alert(`Could not import history: ${error.message}`);
    } finally {
      dom.importInput.value = "";
    }
  });
  reader.readAsText(file);
}

function clearHistory() {
  if (!confirm("Clear all local training history, body progress, and the active session?")) return;
  app.selectedSessionId = null;
  app.store = freshStore();
  saveStore();
  render();
}

function createSession(workoutKey) {
  const workout = getWorkout(workoutKey);
  const exercises = {};
  activeExercises(workout).forEach((exercise) => {
    exercises[exerciseKey(workoutKey, exercise)] = createExerciseLog(exercise, latestExerciseHistory(exercise.exercise)?.log);
  });

  return {
    id: `session-${Date.now()}`,
    workoutKey,
    startedAt: new Date().toISOString(),
    completedAt: null,
    activeRest: null,
    warmup: {},
    exercises,
    notes: ""
  };
}

function createExerciseLog(exercise, previousLog = null) {
  return {
    exercise: exercise.exercise,
    order: exercise.order,
    sets: Array.from({ length: exercise.sets }, (_, index) => ({
      ...createPrefilledSet(exercise, previousLog, index),
      set: index + 1
    }))
  };
}

function createPrefilledSet(exercise, previousLog, index) {
  const previousSet = previousSetForIndex(previousLog, index);
  const plannedWork = plannedWorkValue(exercise);

  return {
    weight: previousSet?.weight || startingWeightValue(exercise),
    unit: previousSet?.unit || "kg",
    reps: isDurationExercise(exercise) ? "" : previousSet?.reps || plannedWork,
    duration: isDurationExercise(exercise) ? previousSet?.duration || plannedWork : "",
    note: "",
    completed: false,
    completedAt: "",
    rest: null
  };
}

function ensureSessionShape(session) {
  const workout = app.plan?.workouts?.[session.workoutKey];
  if (!workout) return;

  session.warmup ||= {};
  session.exercises ||= {};
  session.notes ||= "";
  session.activeRest ||= null;

  activeExercises(workout).forEach((exercise) => {
    const key = exerciseKey(session.workoutKey, exercise);
    if (!session.exercises[key]) {
      session.exercises[key] = createExerciseLog(exercise);
      return;
    }

    const log = session.exercises[key];
    log.exercise ||= exercise.exercise;
    log.order ||= exercise.order;
    log.sets ||= [];
    while (log.sets.length < exercise.sets) {
      log.sets.push({
        set: log.sets.length + 1,
        weight: "",
        unit: "kg",
        reps: "",
        duration: "",
        note: "",
        completed: false,
        completedAt: "",
        rest: null
      });
    }

    log.sets.forEach((set, index) => {
      set.set ||= index + 1;
      set.completed ||= false;
      set.completedAt ||= "";
      if (!("rest" in set)) set.rest = null;
    });
  });
}

function getWorkout(workoutKey) {
  return app.plan.workouts[workoutKey];
}

function activeExercises(workout) {
  return allExercises(workout).filter((exercise) => !exercise.disabled);
}

function allExercises(workout) {
  return workout?.main || [];
}

function getSelectedActiveSession() {
  const active = app.store.activeSession;
  return active && active.workoutKey === app.selectedWorkout ? active : null;
}

function planExerciseForLog(session, log) {
  const workout = app.plan?.workouts?.[session.workoutKey];
  const exercise = workout?.main?.find((item) => item.exercise === log.exercise) ||
    workout?.main?.find((item) => Number(item.order) === Number(log.order));

  return exercise || {
    exercise: log.exercise || "Exercise",
    order: log.order || 0,
    reps: "",
    sets: log.sets?.length || 0
  };
}

function exerciseKey(workoutKey, exercise) {
  return `${workoutKey}-${exercise.order}-${slug(exercise.exercise)}`;
}

function slug(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function numberField(labelText, placeholder, value, enabled, onInput, options = {}) {
  const field = document.createElement("div");
  field.className = "field";

  const label = document.createElement("label");
  label.textContent = labelText;
  if (options.hideLabel) {
    label.className = "visually-hidden";
  }

  const input = document.createElement("input");
  input.type = "number";
  input.inputMode = "decimal";
  input.setAttribute("aria-label", labelText);
  input.placeholder = placeholder;
  input.min = "0";
  input.value = value === undefined || value === null ? "" : value;
  input.disabled = !enabled;
  input.step = "0.5";
  input.addEventListener("input", () => onInput(input.value));

  field.append(label, input);
  return field;
}

function chip(text, variant = "") {
  const element = document.createElement("span");
  element.className = variant ? `target-chip ${variant}` : "target-chip";
  element.textContent = text;
  return element;
}

function linkChip(text, href) {
  const element = document.createElement("a");
  element.className = "target-chip link-chip";
  element.href = href;
  element.target = "_blank";
  element.rel = "noreferrer";
  element.textContent = text;
  return element;
}

function exerciseInitials(name) {
  return String(name)
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

function escapeCssValue(value) {
  if (window.CSS?.escape) {
    return window.CSS.escape(value);
  }
  return String(value).replace(/["\\]/g, "\\$&");
}

function persistAndRefreshExercise(exercise, exerciseLog, refresh = true) {
  const session = getSelectedActiveSession();
  if (!session) return;
  session.exercises[exerciseKey(app.selectedWorkout, exercise)] = exerciseLog;
  saveStore();
  if (refresh) renderExercises();
}

function actionButton(label, onClick, disabled = false) {
  const button = document.createElement("button");
  button.className = "secondary-button quick-action";
  button.type = "button";
  button.textContent = label;
  button.disabled = disabled;
  button.addEventListener("click", onClick);
  return button;
}

function actionGroup(label, buttons) {
  const group = document.createElement("div");
  group.className = "action-group";

  const groupLabel = document.createElement("span");
  groupLabel.className = "action-group-label";
  groupLabel.textContent = label;

  group.append(groupLabel, ...buttons);
  return group;
}

function applyPreviousExerciseValues(exercise, exerciseLog) {
  const previous = latestExerciseHistory(exercise.exercise)?.log;
  if (!previous) return;

  exerciseLog.sets = Array.from({ length: exercise.sets }, (_, index) => ({
    ...createPrefilledSet(exercise, previous, index),
    set: index + 1
  }));
  persistAndRefreshExercise(exercise, exerciseLog);
}

function adjustExerciseWeight(exercise, exerciseLog, delta) {
  exerciseLog.sets.forEach((set) => {
    const current = Number(set.weight);
    if (!Number.isFinite(current) && delta < 0) return;
    set.weight = formatTrainingNumber(Math.max(0, (Number.isFinite(current) ? current : 0) + delta));
    set.unit = set.unit || "kg";
  });
  persistAndRefreshExercise(exercise, exerciseLog);
}

function adjustExerciseWork(exercise, exerciseLog, delta) {
  exerciseLog.sets.forEach((set) => {
    const key = isDurationExercise(exercise) ? "duration" : "reps";
    const fallback = Number(plannedWorkValue(exercise)) || 0;
    const current = Number(set[key]);
    set[key] = formatTrainingNumber(Math.max(0, (Number.isFinite(current) ? current : fallback) + delta));
  });
  persistAndRefreshExercise(exercise, exerciseLog);
}

function copyFirstSetAcrossExercise(exercise, exerciseLog) {
  const first = exerciseLog.sets[0];
  if (!first) return;

  exerciseLog.sets.forEach((set) => {
    set.weight = first.weight;
    set.unit = first.unit || "kg";
    set.reps = first.reps;
    set.duration = first.duration;
  });
  persistAndRefreshExercise(exercise, exerciseLog);
}

function toggleAllSetsDone(exercise, exerciseLog) {
  const session = getSelectedActiveSession();
  if (!session) return;

  const key = exerciseKey(app.selectedWorkout, exercise);
  if (allSetsCompleted(exerciseLog)) {
    clearRestForExercise(session, key);
    exerciseLog.sets.forEach((set) => {
      set.completed = false;
      set.completedAt = "";
      set.rest = null;
    });
  } else {
    finalizeActiveRest(session);
    const completedAt = new Date().toISOString();
    exerciseLog.sets.forEach((set) => {
      if (!set.completed) {
        set.completed = true;
        set.completedAt = completedAt;
        set.rest = null;
      }
    });
  }

  session.exercises[key] = exerciseLog;
  saveStore();
  render();
}

function allSetsCompleted(exerciseLog) {
  return exerciseLog.sets.length > 0 && exerciseLog.sets.every((set) => set.completed);
}

function isSessionComplete(session) {
  const workout = getWorkout(session.workoutKey);
  return activeExercises(workout).every((exercise) => {
    const key = exerciseKey(session.workoutKey, exercise);
    const log = session.exercises?.[key];
    return log && allSetsCompleted(log);
  });
}

function workStep(exercise) {
  return isDurationExercise(exercise) ? 5 : 1;
}

function workDeltaLabel(exercise, delta) {
  const sign = delta > 0 ? "+" : "";
  return isDurationExercise(exercise) ? `${sign}${delta}s` : `${sign}${delta} rep`;
}

function startRestTimer(exercise, exerciseLog, set, setIndex) {
  const session = getSelectedActiveSession();
  if (!session) return;

  const now = new Date();
  const key = exerciseKey(app.selectedWorkout, exercise);
  const bounds = restBounds(exercise);
  finalizeActiveRest(session, now);

  session.activeRest = {
    workoutKey: app.selectedWorkout,
    exerciseKey: key,
    exerciseName: exercise.exercise,
    setIndex,
    setNumber: setIndex + 1,
    startedAt: now.toISOString(),
    targetMinSeconds: bounds.min,
    targetMaxSeconds: bounds.max,
    extraSeconds: 0
  };

  set.rest = {
    startedAt: session.activeRest.startedAt,
    endedAt: "",
    actualSeconds: 0,
    targetMinSeconds: bounds.min,
    targetMaxSeconds: bounds.max,
    extraSeconds: 0
  };

  session.exercises[key] = exerciseLog;
  saveStore();
  renderExercises();
  renderRestTimer();
  renderSessionStatus();
}

function finalizeActiveRest(session, endedAt = new Date()) {
  const rest = session?.activeRest;
  if (!rest) return;

  const set = findRestSet(session, rest);
  if (set) {
    set.rest = {
      startedAt: rest.startedAt,
      endedAt: endedAt.toISOString(),
      actualSeconds: elapsedRestSeconds(rest, endedAt),
      targetMinSeconds: Number(rest.targetMinSeconds || 0),
      targetMaxSeconds: Number(rest.targetMaxSeconds || rest.targetMinSeconds || 0),
      extraSeconds: Number(rest.extraSeconds || 0)
    };
  }

  session.activeRest = null;
}

function syncActiveRestToSet(session) {
  const rest = session?.activeRest;
  if (!rest) return;

  const set = findRestSet(session, rest);
  if (!set) return;

  set.rest = {
    startedAt: rest.startedAt,
    endedAt: "",
    actualSeconds: elapsedRestSeconds(rest),
    targetMinSeconds: Number(rest.targetMinSeconds || 0),
    targetMaxSeconds: Number(rest.targetMaxSeconds || rest.targetMinSeconds || 0),
    extraSeconds: Number(rest.extraSeconds || 0)
  };
}

function clearRestForSet(session, key, setIndex) {
  const rest = session?.activeRest;
  if (rest && rest.exerciseKey === key && Number(rest.setIndex) === setIndex) {
    session.activeRest = null;
  }
}

function clearRestForExercise(session, key) {
  const rest = session?.activeRest;
  if (rest && rest.exerciseKey === key) {
    session.activeRest = null;
  }
}

function findRestSet(session, rest) {
  const log = session?.exercises?.[rest.exerciseKey];
  return log?.sets?.[Number(rest.setIndex)] || null;
}

function renderRestTimer() {
  if (!dom.restDock) return;

  const rest = app.store.activeSession?.activeRest;
  if (!rest) {
    dom.restDock.hidden = true;
    document.body.classList.remove("has-rest-timer");
    return;
  }

  const elapsed = elapsedRestSeconds(rest);
  const min = Number(rest.targetMinSeconds || 0);
  const max = Number(rest.targetMaxSeconds || min) + Number(rest.extraSeconds || 0);
  const state = elapsed < min ? "resting" : elapsed <= max ? "ready" : "long";

  dom.restDock.hidden = false;
  dom.restDock.classList.remove("ready", "long");
  if (state !== "resting") dom.restDock.classList.add(state);
  document.body.classList.add("has-rest-timer");

  dom.restStatus.textContent = state === "resting" ? "Resting" : state === "ready" ? "Ready" : "Long rest";
  dom.restExercise.textContent = `${rest.exerciseName} · Set ${Number(rest.setNumber || rest.setIndex + 1)}`;
  dom.restTarget.textContent = `Target ${formatDuration(min)}-${formatDuration(max)}`;
  dom.restTime.textContent = formatDuration(elapsed);
}

function restSummaryForSet(exercise, set, setIndex) {
  const session = getSelectedActiveSession();
  const key = exerciseKey(app.selectedWorkout, exercise);
  const activeRest = session?.activeRest;

  if (activeRest && activeRest.exerciseKey === key && Number(activeRest.setIndex) === setIndex) {
    return `Rest running ${formatDuration(elapsedRestSeconds(activeRest))}`;
  }

  if (set.rest?.endedAt && Number.isFinite(Number(set.rest.actualSeconds))) {
    return `Rest ${formatDuration(Number(set.rest.actualSeconds))}`;
  }

  return "";
}

function restBounds(exercise) {
  const rest = exercise.rest_seconds;
  if (Array.isArray(rest)) {
    return {
      min: Number(rest[0]) || 60,
      max: Number(rest[1]) || Number(rest[0]) || 60
    };
  }

  const seconds = Number(rest) || 60;
  return { min: seconds, max: seconds };
}

function elapsedRestSeconds(rest, end = new Date()) {
  const startedAt = new Date(rest.startedAt);
  const elapsed = Math.floor((end.getTime() - startedAt.getTime()) / 1000);
  return Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 0;
}

function loadFieldLabel(exercise) {
  return exercise.load_tracking?.entry_label || "Weight";
}

function loadTotalLabel(exercise) {
  return exercise.load_tracking?.total_label || "Total";
}

function describeBaseLoad(exercise) {
  const tracking = exercise.load_tracking;
  const base = Number(tracking?.base_weight_kg);
  if (!Number.isFinite(base) || base <= 0) return "";

  return `${formatTrainingNumber(base)} kg ${tracking.base_label || "base"}`;
}

function totalLoadValue(exercise, set) {
  const tracking = exercise.load_tracking;
  const base = baseLoadValue(exercise);
  if (!tracking || base === null || !hasLoadValue(set.weight) || (set.unit && set.unit !== "kg")) {
    return null;
  }

  const entered = Number(set.weight);
  if (!Number.isFinite(entered)) return null;
  return entered * loadEntryMultiplier(exercise) + base;
}

function loadMathSummary(exercise, set) {
  const tracking = exercise.load_tracking;
  const base = baseLoadValue(exercise);
  const entered = Number(set.weight);
  if (!tracking || base === null || !Number.isFinite(entered)) {
    return "";
  }

  const entry = formatTrainingNumber(entered);
  const baseText = `${formatTrainingNumber(base)} kg ${tracking.base_short_label || tracking.base_label || "base"}`;
  if (loadEntryMode(exercise) === "per_side") {
    const sides = loadEntryMultiplier(exercise);
    return `${entry} kg/side x ${sides} + ${baseText}`;
  }

  return `${entry} kg + ${baseText}`;
}

function baseLoadValue(exercise) {
  const base = Number(exercise.load_tracking?.base_weight_kg);
  return Number.isFinite(base) ? base : null;
}

function loadEntryMode(exercise) {
  return exercise.load_tracking?.entry_mode === "per_side" ? "per_side" : "total";
}

function loadEntryMultiplier(exercise) {
  if (loadEntryMode(exercise) !== "per_side") return 1;
  const sides = Number(exercise.load_tracking?.sides);
  return Number.isFinite(sides) && sides > 0 ? sides : 2;
}

function loadEntrySummary(exercise, value, unit = "kg") {
  const amount = `${value}${unit}`;
  if (loadEntryMode(exercise) === "per_side") {
    return `${amount}/side`;
  }

  return `${amount} ${exercise.load_tracking?.entry_summary_label || "entered"}`;
}

function plannedLoadSummary(exercise) {
  const weight = startingWeightValue(exercise);
  if (!hasLoadValue(weight)) return "";

  const unit = "kg";
  if (exercise.load_tracking) {
    const total = totalLoadValue(exercise, { weight, unit });
    const entered = loadEntrySummary(exercise, weight, unit);
    return total === null
      ? entered
      : `${entered} · ${formatTrainingNumber(total)} ${unit} total`;
  }

  if (Number(weight) === 0) {
    return "Bodyweight";
  }

  return `${weight} ${unit} start`;
}

function hasLoadValue(value) {
  return value !== undefined && value !== null && value !== "";
}

function shouldShowProgression(exercise, exerciseLog) {
  const top = targetTop(exercise);
  if (!top) return false;
  return exerciseLog.sets.every((set) => {
    if (!set.completed) return false;
    const actual = isDurationExercise(exercise) ? Number(set.duration) : Number(set.reps);
    return Number.isFinite(actual) && actual >= top;
  });
}

function targetTop(exercise) {
  const target = exercise.duration_seconds || exercise.reps || exercise.reps_per_leg;
  if (Array.isArray(target)) return Number(target[1]);
  return Number(target);
}

function plannedWorkValue(exercise) {
  const top = targetTop(exercise);
  return Number.isFinite(top) && top > 0 ? String(top) : "";
}

function startingWeightValue(exercise) {
  const weight = Number(exercise.starting_weight_kg);
  return Number.isFinite(weight) ? formatTrainingNumber(weight) : "";
}

function previousSetForIndex(previousLog, index) {
  const sets = previousLog?.sets || [];
  if (!sets.length) return null;
  return sets[index] || sets[sets.length - 1];
}

function isDurationExercise(exercise) {
  return Boolean(exercise.duration_seconds || exercise.duration_minutes);
}

function workFieldLabel(exercise) {
  if (exercise.duration_seconds) return "Seconds";
  if (exercise.duration_minutes) return "Minutes";
  if (exercise.reps_per_leg) return "Reps/leg";
  return "Reps";
}

function workFieldPlaceholder(exercise) {
  if (exercise.duration_seconds) return formatRange(exercise.duration_seconds);
  if (exercise.duration_minutes) return formatRange(exercise.duration_minutes);
  if (exercise.reps_per_leg) return formatRange(exercise.reps_per_leg);
  return formatRange(exercise.reps);
}

function workValue(set, exercise) {
  return isDurationExercise(exercise) ? set.duration : set.reps;
}

function completionText(exerciseLog) {
  const completed = exerciseLog.sets.filter((set) => set.completed).length;
  return `${completed}/${exerciseLog.sets.length} done`;
}

function latestExerciseHistory(exerciseName) {
  for (const session of [...app.store.sessions].reverse()) {
    const logs = Object.values(session.exercises || {});
    const log = logs.find((entry) => entry.exercise === exerciseName);
    if (log) return { session, log };
  }
  return null;
}

function countCompletedSets(session) {
  return Object.values(session.exercises || {}).reduce((total, exercise) => {
    return total + (exercise.sets || []).filter((set) => set.completed).length;
  }, 0);
}

function formatSetSummary(sets, exercise) {
  const completed = sets.filter((set) => set.completed);
  const source = completed.length ? completed : sets;
  return source.map((set) => {
    const work = isDurationExercise(exercise)
      ? `${set.duration || "-"}s`
      : `${set.reps || "-"} reps`;
    const load = formatSetLoadSummary(exercise, set);
    return `${work}${load}`;
  }).join(", ");
}

function formatSetLoadSummary(exercise, set) {
  if (!hasLoadValue(set.weight)) return "";

  const unit = set.unit || "kg";
  const entered = loadEntrySummary(exercise, set.weight, unit);
  const total = totalLoadValue(exercise, set);
  if (total === null) return ` @ ${entered}`;

  return ` @ ${entered} (${formatTrainingNumber(total)}${unit} total)`;
}

function describeMainTarget(exercise) {
  if (exercise.duration_seconds) {
    return `${exercise.sets} x ${formatRange(exercise.duration_seconds)}s`;
  }
  if (exercise.duration_minutes) {
    return `${exercise.sets} x ${formatRange(exercise.duration_minutes)} min`;
  }
  if (exercise.reps_per_leg) {
    return `${exercise.sets} x ${formatRange(exercise.reps_per_leg)} / leg`;
  }
  return `${exercise.sets} x ${formatRange(exercise.reps)} reps`;
}

function describeWarmup(item) {
  const parts = [];
  if (item.sets) parts.push(plural(item.sets, "set"));
  if (item.duration_minutes) parts.push(`${formatRange(item.duration_minutes)} min`);
  if (item.reps) parts.push(`${formatRange(item.reps)} reps`);
  if (item.reps_per_leg) parts.push(`${formatRange(item.reps_per_leg)} reps/leg`);
  if (item.intensity) parts.push(item.intensity);
  return parts.join(" · ");
}

function describeCardio(option) {
  const parts = [];
  if (option.duration_minutes) parts.push(`${formatRange(option.duration_minutes)} min`);
  if (option.speed_kmh) parts.push(`${formatRange(option.speed_kmh)} km/h`);
  if (option.incline_percent) parts.push(`${formatRange(option.incline_percent)}% incline`);
  if (option.intensity) parts.push(option.intensity);
  return parts.join(" · ");
}

function formatRange(value) {
  if (Array.isArray(value)) return `${value[0]}-${value[1]}`;
  if (value === undefined || value === null || value === "") return "";
  return String(value);
}

function formatDuration(seconds) {
  const safeSeconds = Math.max(0, Math.round(Number(seconds) || 0));
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = safeSeconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function formatTrainingNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  return Number.isInteger(number) ? String(number) : String(Number(number.toFixed(1)));
}

function formatValue(value, unit) {
  if (value === undefined || value === null || value === "") return "";
  return `${value} ${unit}`;
}

function formatSessionDate(value) {
  if (!value) return "Unknown date";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric"
  }).format(new Date(value));
}

function formatDateTime(value) {
  if (!value) return "now";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function sessionDurationSummary(session) {
  if (!session?.startedAt || !session?.completedAt) return "";

  const started = new Date(session.startedAt).getTime();
  const completed = new Date(session.completedAt).getTime();
  const minutes = Math.round((completed - started) / 60000);
  if (!Number.isFinite(minutes) || minutes <= 0) return "";
  return `${minutes} min`;
}

function plural(count, noun) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function setTodayLabel() {
  dom.todayLabel.textContent = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric"
  }).format(new Date());
}

function loadStore() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? normalizeStore(JSON.parse(saved)) : freshStore();
  } catch {
    return freshStore();
  }
}

function saveStore() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(app.store));
}

function normalizeStore(value) {
  if (!value || typeof value !== "object") {
    throw new Error("history file is not an object");
  }

  return {
    version: 2,
    activeSession: value.activeSession || null,
    sessions: Array.isArray(value.sessions) ? value.sessions : [],
    bodyMetrics: Array.isArray(value.bodyMetrics)
      ? value.bodyMetrics.map((metric, index) => normalizeBodyMetric(metric, index)).filter(Boolean)
      : []
  };
}

function normalizeBodyMetric(metric, index = 0) {
  if (!metric || typeof metric !== "object") return null;

  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(metric.date || ""))
    ? String(metric.date)
    : localDateInputValue(new Date(metric.createdAt || Date.now()));

  return {
    id: metric.id || `metric-${date}-${index}`,
    date,
    bodyweight_kg: optionalMetricNumber(metric.bodyweight_kg),
    waist_cm: optionalMetricNumber(metric.waist_cm),
    chest_cm: optionalMetricNumber(metric.chest_cm),
    arm_cm: optionalMetricNumber(metric.arm_cm),
    thigh_cm: optionalMetricNumber(metric.thigh_cm),
    hips_cm: optionalMetricNumber(metric.hips_cm),
    notes: String(metric.notes || ""),
    createdAt: metric.createdAt || `${date}T12:00:00.000Z`
  };
}

function freshStore() {
  return JSON.parse(JSON.stringify(DEFAULT_STORE));
}

function mergeImportedStore(imported) {
  const byId = new Map(app.store.sessions.map((session) => [session.id, session]));
  imported.sessions.forEach((session) => {
    if (session?.id && !byId.has(session.id)) {
      app.store.sessions.push(session);
    }
  });

  if (!app.store.activeSession && imported.activeSession) {
    app.store.activeSession = imported.activeSession;
  }

  const metricsById = new Map((app.store.bodyMetrics || []).map((metric) => [metric.id, metric]));
  (imported.bodyMetrics || []).forEach((metric) => {
    if (metric?.id && !metricsById.has(metric.id)) {
      app.store.bodyMetrics.push(metric);
    }
  });
}
