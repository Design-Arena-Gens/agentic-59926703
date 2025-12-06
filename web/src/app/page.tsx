'use client';

import { startTransition, useEffect, useMemo, useState } from "react";
import styles from "./page.module.css";

type Goal = "calories" | "protein" | "carbs" | "fat" | "water";

type MealEntry = {
  id: string;
  type: string;
  description: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  time: string;
  mood: string;
};

type DailyLog = {
  date: string;
  meals: MealEntry[];
  waterIntake: number;
  notes: string;
  cravings: string;
  energy: string;
};

type DailyGoals = Record<Goal, number>;

const STORAGE_KEY = "agentic-diet-tracker-state";

const MEAL_TYPES = ["Breakfast", "Lunch", "Dinner", "Snack", "Dessert"];
const ENERGY_OPTIONS = ["Low", "Neutral", "Elevated"];
const MOOD_OPTIONS = ["Happy", "Balanced", "Stressed", "Tired", "Motivated"];

const defaultGoals: DailyGoals = {
  calories: 2100,
  protein: 120,
  carbs: 240,
  fat: 70,
  water: 8,
};

const getToday = () => new Date().toISOString().split("T")[0];

type MealFormState = {
  type: string;
  description: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  time: string;
  mood: string;
};

type PersistedState = {
  goals: DailyGoals;
  logs: Record<string, DailyLog>;
};

const defaultMealForm: MealFormState = {
  type: MEAL_TYPES[0],
  description: "",
  calories: "",
  protein: "",
  carbs: "",
  fat: "",
  time: "",
  mood: MOOD_OPTIONS[0],
};

const emptyLog = (date: string): DailyLog => ({
  date,
  meals: [],
  waterIntake: 0,
  notes: "",
  cravings: "",
  energy: ENERGY_OPTIONS[1],
});

export default function Home() {
  const [selectedDate, setSelectedDate] = useState<string>(getToday);
  const [logs, setLogs] = useState<Record<string, DailyLog>>({});
  const [goals, setGoals] = useState<DailyGoals>(defaultGoals);
  const [mealForm, setMealForm] = useState<MealFormState>(defaultMealForm);

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) {
      return;
    }
    try {
      const parsed: PersistedState = JSON.parse(stored);
      startTransition(() => {
        setGoals(parsed.goals ?? defaultGoals);
        setLogs(parsed.logs ?? {});
      });
    } catch (error) {
      console.error("Failed to parse stored diet data", error);
    }
  }, []);

  useEffect(() => {
    const payload: PersistedState = {
      goals,
      logs,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }, [goals, logs]);

  const currentLog = useMemo<DailyLog>(() => {
    return logs[selectedDate] ?? emptyLog(selectedDate);
  }, [logs, selectedDate]);

  const totals = useMemo(() => {
    return currentLog.meals.reduce(
      (acc, meal) => {
        acc.calories += meal.calories;
        acc.protein += meal.protein;
        acc.carbs += meal.carbs;
        acc.fat += meal.fat;
        return acc;
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [currentLog.meals]);

  const percentOfGoal = (goal: Goal) => {
    const achieved = goal === "water" ? currentLog.waterIntake : totals[goal];
    const target = goals[goal];
    if (!target) return 0;
    return Math.min(100, Math.round((achieved / target) * 100));
  };

  const updateLog = (date: string, updater: (log: DailyLog) => DailyLog) => {
    setLogs((prev) => {
      const existing = prev[date];
      const baseLog: DailyLog = existing
        ? { ...existing, meals: [...existing.meals] }
        : emptyLog(date);
      const updated = updater(baseLog);
      return { ...prev, [date]: updated };
    });
  };

  const handleAddMeal = () => {
    if (!mealForm.description.trim()) {
      return;
    }

    const newMeal: MealEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: mealForm.type,
      description: mealForm.description.trim(),
      calories: Number(mealForm.calories) || 0,
      protein: Number(mealForm.protein) || 0,
      carbs: Number(mealForm.carbs) || 0,
      fat: Number(mealForm.fat) || 0,
      time: mealForm.time || new Date().toISOString().split("T")[1].slice(0, 5),
      mood: mealForm.mood,
    };

    updateLog(selectedDate, (log) => ({
      ...log,
      meals: [...log.meals, newMeal],
    }));

    setMealForm((prev) => ({
      ...defaultMealForm,
      type: prev.type,
      mood: prev.mood,
    }));
  };

  const handleRemoveMeal = (mealId: string) => {
    updateLog(selectedDate, (log) => ({
      ...log,
      meals: log.meals.filter((meal) => meal.id !== mealId),
    }));
  };

  const adjustWater = (delta: number) => {
    updateLog(selectedDate, (log) => ({
      ...log,
      waterIntake: Math.max(0, log.waterIntake + delta),
    }));
  };

  const handleNotesChange = (key: "notes" | "cravings" | "energy", value: string) => {
    updateLog(selectedDate, (log) => ({
      ...log,
      [key]: value,
    }));
  };

  const updateGoal = (key: Goal, value: number) => {
    setGoals((prev) => ({
      ...prev,
      [key]: Math.max(0, value),
    }));
  };

  const history = useMemo(() => {
    return Object.values(logs)
      .filter((log) => log.meals.length > 0 || log.waterIntake > 0 || log.notes.trim().length > 0)
      .sort((a, b) => (a.date > b.date ? -1 : 1))
      .slice(0, 7);
  }, [logs]);

  const insightMessages = useMemo(() => {
    const insights: string[] = [];

    if (currentLog.meals.length === 0 && currentLog.waterIntake === 0) {
      insights.push("No entries yet. Log your first meal or glass of water to kick things off.");
      return insights;
    }

    const calorieDiff = goals.calories - totals.calories;
    if (totals.calories === 0) {
      insights.push("Calories are still at zero. Record what you eat to calculate your progress.");
    } else if (calorieDiff > 250) {
      insights.push("You are under your calorie target. Consider adding a balanced snack or meal.");
    } else if (calorieDiff < -150) {
      insights.push("You are over your calorie target. Balance it with lighter choices or more activity.");
    } else {
      insights.push("Calories are on track. Keep balancing quality proteins, carbs, and fats.");
    }

    if (totals.protein < goals.protein * 0.8) {
      insights.push("Increase lean protein to support recovery and satiety.");
    }

    if (totals.carbs > goals.carbs * 1.1) {
      insights.push("Carbohydrates are trending high. Opt for fiber-rich veggies to balance.");
    }

    if (currentLog.waterIntake < goals.water) {
      insights.push(`Drink ${goals.water - currentLog.waterIntake} more glass(es) of water to hit your hydration goal.`);
    } else {
      insights.push("Hydration goal met. Great job staying hydrated!");
    }

    if (currentLog.cravings.trim().length > 0) {
      insights.push("You noted cravings. Pair snacks with protein or drink water before eating to check hunger.");
    }

    if (currentLog.energy === "Low") {
      insights.push("Energy is low. Combine complex carbs with protein at the next meal and ensure you are sleeping well.");
    } else if (currentLog.energy === "Elevated") {
      insights.push("Energy feels good—maintain the rhythm with nutrient-dense meals.");
    }

    return insights;
  }, [currentLog, goals, totals]);

  const goalFields: { key: Goal; label: string; unit: string }[] = [
    { key: "calories", label: "Daily Calories", unit: "kcal" },
    { key: "protein", label: "Protein", unit: "g" },
    { key: "carbs", label: "Carbs", unit: "g" },
    { key: "fat", label: "Fat", unit: "g" },
    { key: "water", label: "Water", unit: "glasses" },
  ];

  return (
    <div className={styles.page}>
      <main className={styles.main}>
        <header className={styles.hero}>
          <div>
            <p className={styles.eyebrow}>Daily Diet Agent</p>
            <h1 className={styles.title}>Track, analyze, and coach your daily nutrition habits.</h1>
            <p className={styles.subtitle}>
              Log meals, monitor hydration, and receive adaptive guidance so you can build consistent, sustainable habits.
            </p>
          </div>
          <div className={styles.dateSelector}>
            <label htmlFor="date">Focus date</label>
            <input
              id="date"
              type="date"
              value={selectedDate}
              max={getToday()}
              onChange={(event) => setSelectedDate(event.target.value)}
            />
          </div>
        </header>

        <section className={styles.grid}>
          <section className={styles.card}>
            <h2>Agent Insights</h2>
            <ul className={styles.insights}>
              {insightMessages.map((message, index) => (
                <li key={index}>{message}</li>
              ))}
            </ul>
          </section>

          <section className={styles.card}>
            <h2>Goals</h2>
            <div className={styles.goalGrid}>
              {goalFields.map(({ key, label, unit }) => (
                <label key={key} className={styles.goalField}>
                  <span>{label}</span>
                  <div className={styles.goalInputWrapper}>
                    <input
                      type="number"
                      min={0}
                      value={goals[key]}
                      onChange={(event) => updateGoal(key, Number(event.target.value))}
                    />
                    <span>{unit}</span>
                  </div>
                  <div className={styles.progressBar}>
                    <div
                      className={styles.progressFill}
                      style={{ width: `${percentOfGoal(key)}%` }}
                    />
                  </div>
                </label>
              ))}
            </div>
          </section>

          <section className={styles.card}>
            <h2>Meal Log</h2>
            <div className={styles.mealForm}>
              <div className={styles.formRow}>
                <label>
                  Type
                  <select
                    value={mealForm.type}
                    onChange={(event) => setMealForm((prev) => ({ ...prev, type: event.target.value }))}
                  >
                    {MEAL_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Time
                  <input
                    type="time"
                    value={mealForm.time}
                    onChange={(event) => setMealForm((prev) => ({ ...prev, time: event.target.value }))}
                  />
                </label>
                <label>
                  Mood
                  <select
                    value={mealForm.mood}
                    onChange={(event) => setMealForm((prev) => ({ ...prev, mood: event.target.value }))}
                  >
                    {MOOD_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className={styles.fullWidth}>
                Description
                <input
                  type="text"
                  placeholder="Chicken quinoa bowl, apple, sparkling water..."
                  value={mealForm.description}
                  onChange={(event) => setMealForm((prev) => ({ ...prev, description: event.target.value }))}
                />
              </label>
              <div className={styles.formRow}>
                <label>
                  Calories
                  <input
                    type="number"
                    min={0}
                    value={mealForm.calories}
                    onChange={(event) => setMealForm((prev) => ({ ...prev, calories: event.target.value }))}
                  />
                </label>
                <label>
                  Protein (g)
                  <input
                    type="number"
                    min={0}
                    value={mealForm.protein}
                    onChange={(event) => setMealForm((prev) => ({ ...prev, protein: event.target.value }))}
                  />
                </label>
                <label>
                  Carbs (g)
                  <input
                    type="number"
                    min={0}
                    value={mealForm.carbs}
                    onChange={(event) => setMealForm((prev) => ({ ...prev, carbs: event.target.value }))}
                  />
                </label>
                <label>
                  Fat (g)
                  <input
                    type="number"
                    min={0}
                    value={mealForm.fat}
                    onChange={(event) => setMealForm((prev) => ({ ...prev, fat: event.target.value }))}
                  />
                </label>
              </div>
              <button type="button" className={styles.primaryButton} onClick={handleAddMeal}>
                Add Meal
              </button>
            </div>

            {currentLog.meals.length > 0 ? (
              <ul className={styles.mealList}>
                {currentLog.meals.map((meal) => (
                  <li key={meal.id} className={styles.mealItem}>
                    <div>
                      <strong>{meal.type}</strong> • {meal.time} • {meal.mood}
                      <p>{meal.description}</p>
                    </div>
                    <div className={styles.mealStats}>
                      <span>{meal.calories} kcal</span>
                      <span>{meal.protein}g protein</span>
                      <span>{meal.carbs}g carbs</span>
                      <span>{meal.fat}g fat</span>
                    </div>
                    <button
                      type="button"
                      className={styles.linkButton}
                      onClick={() => handleRemoveMeal(meal.id)}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.emptyState}>No meals logged for this day yet.</p>
            )}
          </section>

          <section className={styles.card}>
            <h2>Hydration &amp; Energy</h2>
            <div className={styles.hydration}>
              <div>
                <p className={styles.hydrationLabel}>Water intake</p>
                <p className={styles.hydrationValue}>
                  {currentLog.waterIntake} / {goals.water} glasses
                </p>
                <div className={styles.hydrationControls}>
                  <button type="button" onClick={() => adjustWater(-1)}>
                    -1
                  </button>
                  <button type="button" onClick={() => adjustWater(1)}>
                    +1
                  </button>
                  <button type="button" onClick={() => adjustWater(2)}>
                    +2
                  </button>
                </div>
              </div>
              <label>
                Energy level
                <div className={styles.segmentedControl}>
                  {ENERGY_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      className={
                        option === currentLog.energy
                          ? `${styles.segmentedOption} ${styles.segmentedOptionActive}`
                          : styles.segmentedOption
                      }
                      onClick={() => handleNotesChange("energy", option)}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </label>
            </div>
            <label className={styles.fullWidth}>
              Cravings or triggers
              <input
                type="text"
                placeholder="Late-night snacks, craving chocolate, etc."
                value={currentLog.cravings}
                onChange={(event) => handleNotesChange("cravings", event.target.value)}
              />
            </label>
            <label className={styles.fullWidth}>
              Notes &amp; reflections
              <textarea
                placeholder="How did today feel? Wins, lessons, adjustments?"
                rows={4}
                value={currentLog.notes}
                onChange={(event) => handleNotesChange("notes", event.target.value)}
              />
            </label>
          </section>

          <section className={styles.card}>
            <h2>Daily Summary</h2>
            <div className={styles.summary}>
              <dl>
                <div>
                  <dt>Calories</dt>
                  <dd>
                    {totals.calories} kcal <span>({percentOfGoal("calories")}% of {goals.calories})</span>
                  </dd>
                </div>
                <div>
                  <dt>Protein</dt>
                  <dd>
                    {totals.protein} g <span>({percentOfGoal("protein")}% of {goals.protein}g)</span>
                  </dd>
                </div>
                <div>
                  <dt>Carbs</dt>
                  <dd>
                    {totals.carbs} g <span>({percentOfGoal("carbs")}% of {goals.carbs}g)</span>
                  </dd>
                </div>
                <div>
                  <dt>Fat</dt>
                  <dd>
                    {totals.fat} g <span>({percentOfGoal("fat")}% of {goals.fat}g)</span>
                  </dd>
                </div>
                <div>
                  <dt>Hydration</dt>
                  <dd>
                    {currentLog.waterIntake} glasses <span>({percentOfGoal("water")}% of target)</span>
                  </dd>
                </div>
              </dl>
              <div className={styles.badges}>
                {percentOfGoal("protein") >= 90 && <span className={styles.badge}>Protein champ</span>}
                {percentOfGoal("water") >= 100 && <span className={styles.badge}>Hydrated hero</span>}
                {Math.abs(goals.calories - totals.calories) <= 150 && totals.calories > 0 && (
                  <span className={styles.badge}>Calorie balance</span>
                )}
                {currentLog.energy === "Elevated" && <span className={styles.badge}>High energy day</span>}
              </div>
            </div>
          </section>

          <section className={styles.cardWide}>
            <h2>Recent History</h2>
            {history.length > 0 ? (
              <ul className={styles.historyList}>
                {history.map((log) => {
                  const totalsForLog = log.meals.reduce(
                    (acc, meal) => {
                      acc.calories += meal.calories;
                      acc.protein += meal.protein;
                      return acc;
                    },
                    { calories: 0, protein: 0 }
                  );
                  return (
                    <li key={log.date} className={styles.historyItem}>
                      <div>
                        <strong>{new Date(log.date).toLocaleDateString()}</strong>
                        <p>
                          {totalsForLog.calories} kcal • {totalsForLog.protein} g protein • {log.waterIntake} glasses water
                        </p>
                        {log.notes && <p className={styles.historyNotes}>{log.notes}</p>}
                      </div>
                      <button
                        type="button"
                        className={styles.linkButton}
                        onClick={() => setSelectedDate(log.date)}
                      >
                        Review day
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={styles.emptyState}>Once you have a few days logged, they will appear here for quick review.</p>
            )}
          </section>
        </section>
      </main>
    </div>
  );
}
