import { useState, useEffect, useCallback, useMemo } from "react";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, Area, AreaChart, CartesianGrid, BarChart, Bar, Cell } from "recharts";

const EXERCISE_MET = {
  "Walking": { light: 2.5, moderate: 3.5, vigorous: 5.0 },
  "Running": { light: 6.0, moderate: 8.5, vigorous: 11.0 },
  "Cycling": { light: 4.0, moderate: 6.5, vigorous: 10.0 },
  "Swimming": { light: 4.5, moderate: 7.0, vigorous: 10.0 },
  "Weights": { light: 3.0, moderate: 5.0, vigorous: 6.5 },
  "HIIT": { light: 5.0, moderate: 8.0, vigorous: 11.0 },
  "Yoga": { light: 2.0, moderate: 3.0, vigorous: 4.0 },
  "Rowing": { light: 4.0, moderate: 7.0, vigorous: 10.0 },
  "Football": { light: 5.0, moderate: 7.0, vigorous: 9.0 },
  "Tennis": { light: 4.0, moderate: 6.0, vigorous: 8.0 },
  "Dancing": { light: 3.0, moderate: 4.5, vigorous: 7.0 },
  "Climbing": { light: 5.0, moderate: 7.5, vigorous: 9.0 },
  "Other": { light: 3.0, moderate: 5.0, vigorous: 7.0 },
};

const MOTIVATIONAL = [
  "Every step forward counts. You're doing this.",
  "Consistency beats perfection. Keep showing up.",
  "Your future self will thank you for today.",
  "Progress isn't always visible. Trust the process.",
  "Small daily improvements lead to stunning results.",
  "You didn't come this far to only come this far.",
  "Discipline is choosing between what you want now and what you want most.",
  "The best project you'll ever work on is you.",
  "It's not about being the best. It's about being better than yesterday.",
  "Fall seven times, stand up eight.",
];

// Storage helpers (localStorage)
function loadData(key) {
  try {
    const val = localStorage.getItem(key);
    return val ? JSON.parse(val) : null;
  } catch { return null; }
}

function saveData(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) { console.error("Storage error:", e); }
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(ds) {
  return new Date(ds + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function formatDateLong(ds) {
  return new Date(ds + "T00:00:00").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function calcBMR(weightKg, heightCm, age, sex) {
  if (sex === "male") return 10 * weightKg + 6.25 * heightCm - 5 * age + 5;
  return 10 * weightKg + 6.25 * heightCm - 5 * age - 161;
}

function calcExerciseCals(exercise, intensity, minutes, weightKg) {
  const met = EXERCISE_MET[exercise]?.[intensity] || 4;
  return Math.round(met * weightKg * (minutes / 60));
}

function getMotivation(entries, profile) {
  if (!entries.length) return MOTIVATIONAL[0];
  const latest = entries[entries.length - 1];
  const current = latest.weight || profile.startWeight;
  const progressPct = profile.startWeight !== profile.targetWeight
    ? Math.round(((profile.startWeight - current) / (profile.startWeight - profile.targetWeight)) * 100) : 0;

  if (progressPct >= 100) return "You've reached your target! Incredible work. Time to maintain and celebrate.";
  if (progressPct >= 75) return "You're in the home stretch — 75%+ of the way there. Don't stop now.";
  if (progressPct >= 50) return "Halfway there! You've proven you can do this.";
  if (progressPct >= 25) return "Solid progress — over a quarter of the way. Keep this momentum going.";

  const idx = Math.abs(todayStr().split("-").reduce((a, b) => a + parseInt(b), 0)) % MOTIVATIONAL.length;
  return MOTIVATIONAL[idx];
}

const SK = { profile: "wt-profile", entries: "wt-entries" };

export default function WeightTracker() {
  const [profile, setProfile] = useState(() => loadData(SK.profile));
  const [entries, setEntries] = useState(() => loadData(SK.entries) || []);
  const [view, setView] = useState("dashboard");
  const [logDate, setLogDate] = useState(todayStr());
  const [logWeight, setLogWeight] = useState("");
  const [logCalories, setLogCalories] = useState("");
  const [logExercise, setLogExercise] = useState("Walking");
  const [logIntensity, setLogIntensity] = useState("moderate");
  const [logDuration, setLogDuration] = useState("");
  const [exercises, setExercises] = useState([]);
  const [saving, setSaving] = useState(false);
  const [foodItems, setFoodItems] = useState([]);
  const [foodName, setFoodName] = useState("");
  const [foodCals, setFoodCals] = useState("");

  // Setup state
  const [setupStep, setSetupStep] = useState(0);
  const [setupName, setSetupName] = useState("");
  const [setupWeight, setSetupWeight] = useState("");
  const [setupTarget, setSetupTarget] = useState("");
  const [setupHeight, setSetupHeight] = useState("");
  const [setupAge, setSetupAge] = useState("");
  const [setupSex, setSetupSex] = useState("male");
  const [setupActivity, setSetupActivity] = useState("1.4");

  // Persist on change
  const updateProfile = useCallback((p) => {
    setProfile(p);
    saveData(SK.profile, p);
  }, []);

  const updateEntries = useCallback((e) => {
    setEntries(e);
    saveData(SK.entries, e);
  }, []);

  // Complete setup
  const completeSetup = useCallback(() => {
    const p = {
      name: setupName || "there",
      startWeight: parseFloat(setupWeight),
      targetWeight: parseFloat(setupTarget),
      heightCm: parseFloat(setupHeight),
      age: parseInt(setupAge),
      sex: setupSex,
      activityMultiplier: parseFloat(setupActivity),
      startDate: todayStr(),
      unit: "kg",
    };
    updateProfile(p);
    updateEntries([{ date: todayStr(), weight: p.startWeight, calories: null, exercises: [] }]);
  }, [setupName, setupWeight, setupTarget, setupHeight, setupAge, setupSex, setupActivity, updateProfile, updateEntries]);

  // Log entry
  const saveLog = useCallback(() => {
    setSaving(true);
    const existing = entries.find(e => e.date === logDate);
    const exerciseList = [...exercises];
    const foodList = [...foodItems];
    // Auto-sum calories from food items if individual items were logged but no total given
    const foodCalTotal = foodList.reduce((s, f) => s + f.calories, 0);
    const finalCalories = logCalories ? parseInt(logCalories) : (foodCalTotal > 0 ? foodCalTotal : (existing?.calories || null));

    const entry = {
      date: logDate,
      weight: logWeight ? parseFloat(logWeight) : (existing?.weight || null),
      calories: finalCalories,
      exercises: exerciseList.length > 0 ? exerciseList : (existing?.exercises || []),
      foods: foodList.length > 0 ? foodList : (existing?.foods || []),
    };

    let newEntries;
    if (existing) {
      newEntries = entries.map(e => e.date === logDate ? entry : e);
    } else {
      newEntries = [...entries, entry].sort((a, b) => a.date.localeCompare(b.date));
    }

    updateEntries(newEntries);
    setLogWeight("");
    setLogCalories("");
    setExercises([]);
    setFoodItems([]);
    setFoodName("");
    setFoodCals("");
    setLogDuration("");
    setSaving(false);
    setView("dashboard");
  }, [entries, logDate, logWeight, logCalories, exercises, foodItems, updateEntries]);

  const addExercise = useCallback(() => {
    if (!logDuration) return;
    const currentWeight = entries.length > 0 ? (entries[entries.length - 1].weight || profile?.startWeight || 80) : 80;
    const cals = calcExerciseCals(logExercise, logIntensity, parseInt(logDuration), currentWeight);
    setExercises(prev => [...prev, { type: logExercise, intensity: logIntensity, minutes: parseInt(logDuration), caloriesBurned: cals }]);
    setLogDuration("");
  }, [logExercise, logIntensity, logDuration, entries, profile]);

  const removeExercise = useCallback((idx) => {
    setExercises(prev => prev.filter((_, i) => i !== idx));
  }, []);

  const addFood = useCallback(() => {
    if (!foodName || !foodCals) return;
    setFoodItems(prev => [...prev, { name: foodName.trim(), calories: parseInt(foodCals) }]);
    setFoodName("");
    setFoodCals("");
  }, [foodName, foodCals]);

  const removeFood = useCallback((idx) => {
    setFoodItems(prev => prev.filter((_, i) => i !== idx));
  }, []);

  // Computed stats
  const stats = useMemo(() => {
    if (!profile || entries.length === 0) return null;

    const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
    const latest = sorted[sorted.length - 1];
    const currentWeight = latest.weight || profile.startWeight;
    const totalLost = profile.startWeight - currentWeight;
    const remaining = currentWeight - profile.targetWeight;
    const progressPct = profile.startWeight !== profile.targetWeight
      ? Math.min(100, Math.max(0, ((profile.startWeight - currentWeight) / (profile.startWeight - profile.targetWeight)) * 100))
      : 100;

    const last7 = sorted.filter(e => e.calories !== null).slice(-7);
    const avgCalories = last7.length > 0 ? Math.round(last7.reduce((s, e) => s + e.calories, 0) / last7.length) : null;

    const bmr = calcBMR(currentWeight, profile.heightCm, profile.age, profile.sex);
    const tdee = Math.round(bmr * profile.activityMultiplier);

    const last7Ex = sorted.slice(-7);
    const avgExCals = Math.round(last7Ex.reduce((s, e) => s + (e.exercises || []).reduce((es, ex) => es + (ex.caloriesBurned || 0), 0), 0) / last7Ex.length);

    const dailyNet = avgCalories !== null ? (avgCalories - tdee - avgExCals) : null;

    // Projection
    const projectionData = [];
    const today = todayStr();

    for (const e of sorted) {
      if (e.weight) {
        projectionData.push({ date: e.date, label: formatDate(e.date), actual: parseFloat(e.weight.toFixed(1)), projected: null });
      }
    }

    if (dailyNet !== null) {
      const dailyWeightChange = dailyNet / 7700;
      let projWeight = currentWeight;
      for (let d = 1; d <= 90; d++) {
        const date = new Date(today + "T00:00:00");
        date.setDate(date.getDate() + d);
        const ds = date.toISOString().slice(0, 10);
        projWeight += dailyWeightChange;
        if (d % 3 === 0 || d === 90) {
          projectionData.push({ date: ds, label: formatDate(ds), actual: null, projected: parseFloat(Math.max(0, projWeight).toFixed(1)) });
        }
      }
    }

    // Streak
    let streak = 0;
    const t = todayStr();
    for (let i = sorted.length - 1; i >= 0; i--) {
      const expected = new Date(t + "T00:00:00");
      expected.setDate(expected.getDate() - (sorted.length - 1 - i));
      if (sorted[i].date === expected.toISOString().slice(0, 10) && sorted[i].calories !== null) streak++;
      else break;
    }

    let etaDays = null;
    if (dailyNet !== null && dailyNet < 0 && remaining > 0) {
      etaDays = Math.ceil((remaining * 7700) / Math.abs(dailyNet));
    }

    return { currentWeight, totalLost, remaining, progressPct, avgCalories, tdee, avgExCals, dailyNet, projectionData, streak, etaDays, latest };
  }, [profile, entries]);

  // Food insights
  const foodInsights = useMemo(() => {
    const allFoods = entries.flatMap(e => (e.foods || []).map(f => ({ ...f, date: e.date })));
    if (allFoods.length === 0) return null;

    // Aggregate by name (case-insensitive)
    const agg = {};
    for (const f of allFoods) {
      const key = f.name.toLowerCase().trim();
      if (!agg[key]) agg[key] = { name: f.name, totalCals: 0, count: 0, avgCals: 0 };
      agg[key].totalCals += f.calories;
      agg[key].count += 1;
    }
    Object.values(agg).forEach(v => { v.avgCals = Math.round(v.totalCals / v.count); });

    // Top offenders by total calories
    const byTotal = Object.values(agg).sort((a, b) => b.totalCals - a.totalCals);
    // Most frequent
    const byFrequency = Object.values(agg).sort((a, b) => b.count - a.count);
    // Highest single-hit items (avg cals per entry)
    const byAvg = Object.values(agg).sort((a, b) => b.avgCals - a.avgCals);

    // Bar chart data (top 10 by total)
    const barData = byTotal.slice(0, 10).map(f => ({
      name: f.name.length > 14 ? f.name.slice(0, 13) + "…" : f.name,
      fullName: f.name,
      totalCals: f.totalCals,
      count: f.count,
      avgCals: f.avgCals,
    }));

    // Word cloud data — all items, sized by total cals
    const maxCals = byTotal[0]?.totalCals || 1;
    const cloudData = byTotal.slice(0, 30).map(f => ({
      text: f.name,
      size: Math.max(12, Math.round((f.totalCals / maxCals) * 42)),
      cals: f.totalCals,
      count: f.count,
      color: f.totalCals / maxCals > 0.6 ? "#f85149" : f.totalCals / maxCals > 0.3 ? "#d29922" : "#3fb950",
    }));

    // Daily food breakdown for recent days
    const recentDays = [...entries].filter(e => (e.foods || []).length > 0).slice(-7).reverse();

    return { barData, cloudData, byTotal, byFrequency, byAvg, recentDays, totalItems: allFoods.length };
  }, [entries]);

  const resetAll = useCallback(() => {
    localStorage.removeItem(SK.profile);
    localStorage.removeItem(SK.entries);
    setProfile(null);
    setEntries([]);
    setView("dashboard");
  }, []);

  // ─── SETUP FLOW ───
  if (!profile) {
    return (
      <div style={{ fontFamily: "'DM Sans', sans-serif", minHeight: "100vh", background: "linear-gradient(145deg, #0d1117 0%, #161b22 40%, #0d1117 100%)", color: "#e6edf3", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
        <style>{`
          @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=DM+Mono:wght@400;500&display=swap');
          * { box-sizing: border-box; margin: 0; padding: 0; }
          .setup-card { background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06); border-radius: 20px; padding: 36px; max-width: 440px; width: 100%; }
          .s-input { width: 100%; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); color: #e6edf3; padding: 14px 16px; border-radius: 12px; font-size: 16px; font-family: inherit; outline: none; transition: border 0.2s; margin-bottom: 16px; -webkit-appearance: none; }
          .s-input:focus { border-color: #58a6ff; }
          .s-btn { padding: 14px 28px; border: none; border-radius: 12px; font-family: inherit; font-size: 15px; font-weight: 600; cursor: pointer; transition: all 0.2s; }
          .s-btn-p { background: linear-gradient(135deg, #238636, #2ea043); color: white; }
          .s-btn-p:hover { transform: translateY(-1px); box-shadow: 0 6px 24px rgba(35,134,54,0.3); }
          .s-btn-s { background: rgba(255,255,255,0.06); color: #8b949e; }
          .s-label { font-size: 12px; font-weight: 600; color: #8b949e; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; display: block; }
          .s-radio { display: flex; gap: 8px; margin-bottom: 16px; }
          .s-radio button { flex: 1; padding: 12px; border-radius: 10px; border: 2px solid rgba(255,255,255,0.08); background: transparent; color: #8b949e; font-family: inherit; font-size: 14px; font-weight: 500; cursor: pointer; transition: all 0.2s; }
          .s-radio button.active { border-color: #58a6ff; color: #e6edf3; background: rgba(88,166,255,0.08); }
          .fade-in { animation: fadeIn 0.4s ease both; }
          @keyframes fadeIn { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
        `}</style>

        <div className="setup-card fade-in">
          {setupStep === 0 && (<>
            <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 6, background: "linear-gradient(135deg, #58a6ff, #3fb950)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>Let's get started</div>
            <p style={{ color: "#8b949e", fontSize: 14, marginBottom: 28, lineHeight: 1.6 }}>A few quick details to personalise your tracker.</p>
            <label className="s-label">What should I call you?</label>
            <input className="s-input" placeholder="Your name" value={setupName} onChange={e => setSetupName(e.target.value)} />
            <label className="s-label">Sex (for calorie estimation)</label>
            <div className="s-radio">
              <button className={setupSex === "male" ? "active" : ""} onClick={() => setSetupSex("male")}>Male</button>
              <button className={setupSex === "female" ? "active" : ""} onClick={() => setSetupSex("female")}>Female</button>
            </div>
            <label className="s-label">Age</label>
            <input className="s-input" type="number" inputMode="numeric" placeholder="e.g. 30" value={setupAge} onChange={e => setSetupAge(e.target.value)} />
            <button className="s-btn s-btn-p" style={{ width: "100%" }} onClick={() => setSetupStep(1)} disabled={!setupAge}>Continue →</button>
          </>)}

          {setupStep === 1 && (<>
            <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Your measurements</div>
            <p style={{ color: "#8b949e", fontSize: 14, marginBottom: 28, lineHeight: 1.6 }}>Used for BMR and calorie burn calculations.</p>
            <label className="s-label">Height (cm)</label>
            <input className="s-input" type="number" inputMode="numeric" placeholder="e.g. 178" value={setupHeight} onChange={e => setSetupHeight(e.target.value)} />
            <label className="s-label">Current weight (kg)</label>
            <input className="s-input" type="number" inputMode="decimal" step="0.1" placeholder="e.g. 85.5" value={setupWeight} onChange={e => setSetupWeight(e.target.value)} />
            <label className="s-label">Target weight (kg)</label>
            <input className="s-input" type="number" inputMode="decimal" step="0.1" placeholder="e.g. 75.0" value={setupTarget} onChange={e => setSetupTarget(e.target.value)} />
            <label className="s-label">Activity level (excluding exercise)</label>
            <div className="s-radio" style={{ flexWrap: "wrap" }}>
              {[{ v: "1.2", l: "Sedentary" }, { v: "1.4", l: "Lightly active" }, { v: "1.6", l: "Moderately active" }, { v: "1.8", l: "Very active" }].map(a => (
                <button key={a.v} className={setupActivity === a.v ? "active" : ""} onClick={() => setSetupActivity(a.v)}>{a.l}</button>
              ))}
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button className="s-btn s-btn-s" onClick={() => setSetupStep(0)}>← Back</button>
              <button className="s-btn s-btn-p" style={{ flex: 1 }} onClick={completeSetup} disabled={!setupWeight || !setupTarget || !setupHeight}>Start Tracking →</button>
            </div>
          </>)}
        </div>
      </div>
    );
  }

  // ─── MAIN APP ───
  const todayEntry = entries.find(e => e.date === todayStr());

  return (
    <div style={{ fontFamily: "'DM Sans', sans-serif", minHeight: "100vh", background: "linear-gradient(145deg, #0d1117 0%, #161b22 40%, #0d1117 100%)", color: "#e6edf3", padding: "20px 16px 100px" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=DM+Mono:wght@400;500&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        ::-webkit-scrollbar { width: 5px; } ::-webkit-scrollbar-thumb { background: #30363d; border-radius: 3px; }
        .card { background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.06); border-radius: 16px; padding: 20px; margin-bottom: 14px; }
        .btn { padding: 10px 20px; border: none; border-radius: 10px; font-family: inherit; font-size: 14px; font-weight: 600; cursor: pointer; transition: all 0.2s; }
        .btn-g { background: linear-gradient(135deg, #238636, #2ea043); color: white; }
        .btn-g:hover { transform: translateY(-1px); box-shadow: 0 4px 16px rgba(35,134,54,0.3); }
        .btn-s { background: rgba(255,255,255,0.06); color: #8b949e; border: 1px solid rgba(255,255,255,0.08); }
        .btn-s:hover { background: rgba(255,255,255,0.08); }
        .inp { background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); color: #e6edf3; padding: 12px 14px; border-radius: 10px; font-size: 15px; font-family: inherit; outline: none; width: 100%; -webkit-appearance: none; }
        .inp:focus { border-color: #58a6ff; }
        select.inp { cursor: pointer; }
        .lbl { font-size: 11px; font-weight: 600; color: #8b949e; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 5px; display: block; }
        .stat-num { font-size: 28px; font-weight: 700; font-family: 'DM Mono', monospace; line-height: 1; }
        .stat-label { font-size: 11px; font-weight: 600; color: #8b949e; text-transform: uppercase; letter-spacing: 0.8px; margin-top: 4px; }
        .nav { position: fixed; bottom: 0; left: 0; right: 0; background: rgba(13,17,23,0.95); backdrop-filter: blur(12px); border-top: 1px solid rgba(255,255,255,0.06); display: flex; justify-content: center; gap: 4px; padding: 10px 16px env(safe-area-inset-bottom, 0px); z-index: 100; }
        .nav-btn { flex: 1; max-width: 100px; padding: 8px 0; border: none; background: transparent; color: #484f58; font-family: inherit; font-size: 11px; font-weight: 600; cursor: pointer; border-radius: 10px; transition: all 0.2s; display: flex; flex-direction: column; align-items: center; gap: 4px; }
        .nav-btn.active { color: #58a6ff; background: rgba(88,166,255,0.06); }
        .nav-btn .nav-icon { font-size: 20px; }
        .fade-in { animation: fadeIn 0.35s ease both; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        .progress-bg { height: 10px; background: rgba(255,255,255,0.06); border-radius: 5px; overflow: hidden; }
        .progress-fill { height: 100%; border-radius: 5px; transition: width 0.6s ease; }
        .ex-tag { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; background: rgba(88,166,255,0.08); border: 1px solid rgba(88,166,255,0.15); border-radius: 8px; font-size: 12px; color: #58a6ff; font-weight: 500; }
        .ex-tag .remove { cursor: pointer; opacity: 0.5; transition: opacity 0.15s; }
        .ex-tag .remove:hover { opacity: 1; }
        .hist-row { display: flex; align-items: center; justify-content: space-between; padding: 12px 0; border-bottom: 1px solid rgba(255,255,255,0.04); }
        .hist-row:last-child { border-bottom: none; }
        .radio-row { display: flex; gap: 6px; margin-bottom: 14px; }
        .radio-row button { flex: 1; padding: 10px 8px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.08); background: transparent; color: #8b949e; font-family: inherit; font-size: 13px; font-weight: 500; cursor: pointer; transition: all 0.15s; }
        .radio-row button.active { border-color: #58a6ff; color: #e6edf3; background: rgba(88,166,255,0.08); }
      `}</style>

      <div style={{ maxWidth: 520, margin: "0 auto" }}>

        {/* ─── DASHBOARD ─── */}
        {view === "dashboard" && stats && (
          <div className="fade-in">
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 14, color: "#8b949e", fontWeight: 500 }}>{formatDateLong(todayStr())}</div>
              <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>Hey {profile.name} 👋</div>
            </div>

            <div className="card" style={{ background: "linear-gradient(135deg, rgba(35,134,54,0.08), rgba(88,166,255,0.05))", borderColor: "rgba(35,134,54,0.15)" }}>
              <p style={{ fontSize: 14, lineHeight: 1.6, color: "#b1bac4", fontStyle: "italic" }}>"{getMotivation(entries, profile)}"</p>
            </div>

            <div className="card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 12 }}>
                <div>
                  <div className="stat-num" style={{ color: "#e6edf3" }}>{stats.currentWeight.toFixed(1)}<span style={{ fontSize: 14, color: "#8b949e", fontWeight: 500 }}> kg</span></div>
                  <div className="stat-label">Current weight</div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: 18, fontWeight: 700, color: stats.totalLost >= 0 ? "#3fb950" : "#f85149", fontFamily: "'DM Mono', monospace" }}>
                    {stats.totalLost >= 0 ? "−" : "+"}{Math.abs(stats.totalLost).toFixed(1)} kg
                  </div>
                  <div className="stat-label">Total lost</div>
                </div>
              </div>
              <div className="progress-bg">
                <div className="progress-fill" style={{ width: `${Math.min(100, stats.progressPct)}%`, background: "linear-gradient(90deg, #238636, #3fb950)" }} />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 11, color: "#484f58" }}>
                <span>{profile.startWeight} kg</span>
                <span style={{ color: "#3fb950", fontWeight: 600 }}>{Math.round(stats.progressPct)}%</span>
                <span>{profile.targetWeight} kg</span>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
              <div className="card" style={{ textAlign: "center" }}>
                <div className="stat-num" style={{ color: stats.avgCalories && stats.dailyNet < 0 ? "#3fb950" : stats.dailyNet > 0 ? "#f85149" : "#e6edf3" }}>
                  {stats.avgCalories !== null ? stats.avgCalories : "—"}
                </div>
                <div className="stat-label">Avg daily cals (7d)</div>
              </div>
              <div className="card" style={{ textAlign: "center" }}>
                <div className="stat-num" style={{ color: "#58a6ff" }}>{stats.tdee + stats.avgExCals}</div>
                <div className="stat-label">TDEE + exercise</div>
              </div>
              <div className="card" style={{ textAlign: "center" }}>
                <div className="stat-num" style={{ color: stats.dailyNet !== null && stats.dailyNet < 0 ? "#3fb950" : "#f85149" }}>
                  {stats.dailyNet !== null ? `${stats.dailyNet > 0 ? "+" : ""}${stats.dailyNet}` : "—"}
                </div>
                <div className="stat-label">Daily net (cal)</div>
              </div>
              <div className="card" style={{ textAlign: "center" }}>
                <div className="stat-num" style={{ color: "#d2a8ff" }}>{stats.etaDays !== null ? `${stats.etaDays}d` : "—"}</div>
                <div className="stat-label">ETA to target</div>
              </div>
            </div>

            {stats.streak > 1 && (
              <div className="card" style={{ display: "flex", alignItems: "center", gap: 12, background: "rgba(210,168,255,0.04)", borderColor: "rgba(210,168,255,0.1)" }}>
                <div style={{ fontSize: 32 }}>🔥</div>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{stats.streak}-day logging streak</div>
                  <div style={{ fontSize: 12, color: "#8b949e" }}>Keep it going — consistency is everything</div>
                </div>
              </div>
            )}

            {stats.projectionData.length > 1 && (
              <div className="card">
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Weight Projection</div>
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={stats.projectionData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                    <defs>
                      <linearGradient id="actualGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#3fb950" stopOpacity={0.15} />
                        <stop offset="95%" stopColor="#3fb950" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                    <XAxis dataKey="label" tick={{ fill: "#484f58", fontSize: 10 }} interval="preserveStartEnd" tickLine={false} axisLine={{ stroke: "rgba(255,255,255,0.06)" }} />
                    <YAxis tick={{ fill: "#484f58", fontSize: 10 }} tickLine={false} axisLine={false} domain={["auto", "auto"]} />
                    <Tooltip contentStyle={{ background: "#161b22", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, fontSize: 13, color: "#e6edf3" }} labelStyle={{ color: "#8b949e", fontSize: 11 }} />
                    <ReferenceLine y={profile.targetWeight} stroke="#3fb950" strokeDasharray="6 4" strokeWidth={1.5} label={{ value: `Target: ${profile.targetWeight}kg`, fill: "#3fb950", fontSize: 10, position: "right" }} />
                    <Area type="monotone" dataKey="actual" stroke="#3fb950" strokeWidth={2.5} fill="url(#actualGrad)" dot={{ r: 3, fill: "#3fb950" }} connectNulls={false} name="Actual" />
                    <Line type="monotone" dataKey="projected" stroke="#58a6ff" strokeWidth={2} strokeDasharray="6 3" dot={false} connectNulls={false} name="Projected" />
                  </AreaChart>
                </ResponsiveContainer>
                <div style={{ fontSize: 11, color: "#484f58", marginTop: 8, textAlign: "center" }}>Based on 7-day avg intake vs TDEE · 90-day projection</div>
              </div>
            )}

            <div className="card">
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>Today</div>
              {todayEntry ? (
                <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontSize: 11, color: "#8b949e", fontWeight: 600 }}>WEIGHT</div>
                    <div style={{ fontSize: 16, fontWeight: 600, fontFamily: "'DM Mono', monospace" }}>{todayEntry.weight ? `${todayEntry.weight} kg` : "Not logged"}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: "#8b949e", fontWeight: 600 }}>CALORIES</div>
                    <div style={{ fontSize: 16, fontWeight: 600, fontFamily: "'DM Mono', monospace" }}>{todayEntry.calories !== null ? todayEntry.calories : "Not logged"}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11, color: "#8b949e", fontWeight: 600 }}>EXERCISE</div>
                    <div style={{ fontSize: 16, fontWeight: 600, fontFamily: "'DM Mono', monospace" }}>
                      {todayEntry.exercises?.length > 0 ? `${todayEntry.exercises.reduce((s, e) => s + e.caloriesBurned, 0)} cal burned` : "None"}
                    </div>
                  </div>
                </div>
              ) : (
                <p style={{ color: "#484f58", fontSize: 13 }}>Nothing logged yet — tap Log below to get started.</p>
              )}
            </div>
          </div>
        )}

        {/* ─── LOG ENTRY ─── */}
        {view === "log" && (
          <div className="fade-in">
            <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>Log Entry</div>

            <div className="card">
              <label className="lbl">Date</label>
              <input className="inp" type="date" value={logDate} onChange={e => setLogDate(e.target.value)} style={{ marginBottom: 14 }} />
              <label className="lbl">Weight (kg) — leave blank to skip</label>
              <input className="inp" type="number" inputMode="decimal" step="0.1" placeholder="e.g. 84.2" value={logWeight} onChange={e => setLogWeight(e.target.value)} style={{ marginBottom: 14 }} />
              <label className="lbl">Total calories consumed today</label>
              <input className="inp" type="number" inputMode="numeric" placeholder={foodItems.length > 0 ? `Auto-sum: ${foodItems.reduce((s,f) => s + f.calories, 0)} cal (or override)` : "e.g. 1800"} value={logCalories} onChange={e => setLogCalories(e.target.value)} />
              {foodItems.length > 0 && !logCalories && (
                <div style={{ fontSize: 11, color: "#3fb950", marginTop: 4 }}>Will auto-total from food items below: {foodItems.reduce((s,f) => s + f.calories, 0)} cal</div>
              )}
            </div>

            {/* Food Items */}
            <div className="card">
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>What did you eat?</div>
              <div style={{ fontSize: 12, color: "#8b949e", marginBottom: 12 }}>Log individual items to spot habits over time</div>
              <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
                <input className="inp" placeholder="e.g. Domino's pizza" value={foodName} onChange={e => setFoodName(e.target.value)} style={{ flex: 2 }} />
                <input className="inp" type="number" inputMode="numeric" placeholder="cal" value={foodCals} onChange={e => setFoodCals(e.target.value)} style={{ flex: 1, minWidth: 70 }} />
                <button className="btn btn-s" onClick={addFood} disabled={!foodName || !foodCals} style={{ whiteSpace: "nowrap" }}>+ Add</button>
              </div>
              {foodItems.length > 0 && (
                <div>
                  {foodItems.map((f, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 0", borderBottom: i < foodItems.length - 1 ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                      <span style={{ fontSize: 14, fontWeight: 500 }}>{f.name}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ fontSize: 13, fontFamily: "'DM Mono', monospace", color: "#f85149" }}>{f.calories} cal</span>
                        <span style={{ cursor: "pointer", color: "#484f58", fontSize: 16 }} onClick={() => removeFood(i)}>✕</span>
                      </div>
                    </div>
                  ))}
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, paddingTop: 8, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: "#8b949e" }}>TOTAL</span>
                    <span style={{ fontSize: 14, fontWeight: 700, fontFamily: "'DM Mono', monospace" }}>{foodItems.reduce((s, f) => s + f.calories, 0)} cal</span>
                  </div>
                </div>
              )}
            </div>

            <div className="card">
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Exercise</div>
              <label className="lbl">Type</label>
              <select className="inp" value={logExercise} onChange={e => setLogExercise(e.target.value)} style={{ marginBottom: 10 }}>
                {Object.keys(EXERCISE_MET).map(e => <option key={e} value={e}>{e}</option>)}
              </select>
              <label className="lbl">Intensity</label>
              <div className="radio-row">
                {["light", "moderate", "vigorous"].map(i => (
                  <button key={i} className={logIntensity === i ? "active" : ""} onClick={() => setLogIntensity(i)}>{i.charAt(0).toUpperCase() + i.slice(1)}</button>
                ))}
              </div>
              <label className="lbl">Duration (minutes)</label>
              <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
                <input className="inp" type="number" inputMode="numeric" placeholder="e.g. 30" value={logDuration} onChange={e => setLogDuration(e.target.value)} style={{ flex: 1 }} />
                <button className="btn btn-s" onClick={addExercise} disabled={!logDuration}>+ Add</button>
              </div>
              {exercises.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
                  {exercises.map((ex, i) => (
                    <div key={i} className="ex-tag">
                      {ex.type} · {ex.minutes}m · ~{ex.caloriesBurned} cal
                      <span className="remove" onClick={() => removeExercise(i)}>✕</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button className="btn btn-g" style={{ width: "100%", padding: 16, fontSize: 16 }} onClick={saveLog} disabled={saving}>
              {saving ? "Saving..." : "Save Entry ✓"}
            </button>
          </div>
        )}

        {/* ─── HISTORY ─── */}
        {view === "history" && (
          <div className="fade-in">
            <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>History</div>
            <div className="card">
              {entries.length === 0 && <p style={{ color: "#484f58", fontSize: 13 }}>No entries yet.</p>}
              {[...entries].reverse().map((e, i) => (
                <div key={i} className="hist-row">
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{formatDateLong(e.date)}</div>
                    <div style={{ fontSize: 12, color: "#8b949e", marginTop: 2 }}>
                      {e.exercises?.length > 0 && e.exercises.map(ex => `${ex.type} ${ex.minutes}m`).join(", ")}
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: 14, fontWeight: 600, fontFamily: "'DM Mono', monospace" }}>{e.weight ? `${e.weight} kg` : "—"}</div>
                    <div style={{ fontSize: 12, color: e.calories ? "#8b949e" : "#484f58", fontFamily: "'DM Mono', monospace" }}>{e.calories !== null ? `${e.calories} cal` : "—"}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ─── INSIGHTS ─── */}
        {view === "insights" && (
          <div className="fade-in">
            <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 6 }}>Food Insights</div>
            <p style={{ fontSize: 13, color: "#8b949e", marginBottom: 20, lineHeight: 1.5 }}>Spot your calorie habits — the bigger and redder, the more calories it's adding up to.</p>

            {!foodInsights ? (
              <div className="card" style={{ textAlign: "center", padding: 40 }}>
                <div style={{ fontSize: 32, marginBottom: 12 }}>🍽️</div>
                <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 6 }}>No food items logged yet</div>
                <p style={{ fontSize: 13, color: "#8b949e" }}>Start logging what you eat in the Log tab and your habits will appear here.</p>
              </div>
            ) : (<>
              {/* Word Cloud */}
              <div className="card">
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 14 }}>Calorie Cloud</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 12px", justifyContent: "center", alignItems: "center", minHeight: 120, padding: "10px 0" }}>
                  {foodInsights.cloudData.map((item, i) => (
                    <span key={i} style={{
                      fontSize: item.size,
                      fontWeight: item.size > 28 ? 700 : item.size > 18 ? 600 : 500,
                      color: item.color,
                      lineHeight: 1.3,
                      cursor: "default",
                      transition: "transform 0.15s",
                      opacity: 0.7 + (item.size / 42) * 0.3,
                    }}
                    title={`${item.text}: ${item.cals} cal total (${item.count}×)`}
                    >
                      {item.text}
                    </span>
                  ))}
                </div>
                <div style={{ fontSize: 11, color: "#484f58", textAlign: "center", marginTop: 8 }}>
                  <span style={{ color: "#f85149" }}>● Red</span> = highest calories · <span style={{ color: "#d29922" }}>● Amber</span> = moderate · <span style={{ color: "#3fb950" }}>● Green</span> = lower
                </div>
              </div>

              {/* Top Offenders Bar Chart */}
              <div className="card">
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 14 }}>Top Calorie Sources</div>
                <ResponsiveContainer width="100%" height={Math.max(200, foodInsights.barData.length * 36)}>
                  <BarChart data={foodInsights.barData} layout="vertical" margin={{ top: 0, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" horizontal={false} />
                    <XAxis type="number" tick={{ fill: "#484f58", fontSize: 10 }} tickLine={false} axisLine={{ stroke: "rgba(255,255,255,0.06)" }} />
                    <YAxis type="category" dataKey="name" tick={{ fill: "#8b949e", fontSize: 11 }} tickLine={false} axisLine={false} width={100} />
                    <Tooltip
                      contentStyle={{ background: "#161b22", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, fontSize: 13, color: "#e6edf3" }}
                      formatter={(val, name, props) => [`${val} cal total (${props.payload.count}× logged, avg ${props.payload.avgCals} cal each)`, ""]}
                      labelFormatter={(label) => label}
                    />
                    <Bar dataKey="totalCals" radius={[0, 6, 6, 0]} name="Total Calories">
                      {foodInsights.barData.map((entry, i) => {
                        const ratio = entry.totalCals / (foodInsights.barData[0]?.totalCals || 1);
                        const color = ratio > 0.6 ? "#f85149" : ratio > 0.3 ? "#d29922" : "#3fb950";
                        return <Cell key={i} fill={color} fillOpacity={0.7} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Stats summary */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 14 }}>
                <div className="card" style={{ textAlign: "center", padding: 14 }}>
                  <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "'DM Mono', monospace", color: "#58a6ff" }}>{foodInsights.totalItems}</div>
                  <div className="stat-label">Items logged</div>
                </div>
                <div className="card" style={{ textAlign: "center", padding: 14 }}>
                  <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "'DM Mono', monospace", color: "#f85149" }}>{foodInsights.byTotal[0]?.name || "—"}</div>
                  <div className="stat-label">Biggest source</div>
                </div>
                <div className="card" style={{ textAlign: "center", padding: 14 }}>
                  <div style={{ fontSize: 22, fontWeight: 700, fontFamily: "'DM Mono', monospace", color: "#d29922" }}>{foodInsights.byFrequency[0]?.count || 0}×</div>
                  <div className="stat-label">Most frequent</div>
                </div>
              </div>

              {/* Repeat offenders list */}
              <div className="card">
                <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Repeat Offenders</div>
                {foodInsights.byFrequency.filter(f => f.count >= 2).slice(0, 8).map((f, i) => (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: i < 7 ? "1px solid rgba(255,255,255,0.04)" : "none" }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{f.name}</div>
                      <div style={{ fontSize: 11, color: "#8b949e" }}>Logged {f.count} times · avg {f.avgCals} cal</div>
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 700, fontFamily: "'DM Mono', monospace", color: f.totalCals / (foodInsights.byTotal[0]?.totalCals || 1) > 0.4 ? "#f85149" : "#8b949e" }}>
                      {f.totalCals} cal
                    </div>
                  </div>
                ))}
                {foodInsights.byFrequency.filter(f => f.count >= 2).length === 0 && (
                  <p style={{ color: "#484f58", fontSize: 13 }}>Keep logging — repeat patterns will appear after a few days.</p>
                )}
              </div>

              {/* Recent day breakdowns */}
              {foodInsights.recentDays.length > 0 && (
                <div className="card">
                  <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 12 }}>Recent Day Breakdowns</div>
                  {foodInsights.recentDays.map((day, di) => (
                    <div key={di} style={{ marginBottom: di < foodInsights.recentDays.length - 1 ? 16 : 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: "#58a6ff", marginBottom: 6 }}>{formatDateLong(day.date)}</div>
                      {(day.foods || []).map((f, fi) => {
                        const dayTotal = (day.foods || []).reduce((s, x) => s + x.calories, 0);
                        const pct = dayTotal > 0 ? (f.calories / dayTotal) * 100 : 0;
                        return (
                          <div key={fi} style={{ marginBottom: 4 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 2 }}>
                              <span style={{ color: "#e6edf3" }}>{f.name}</span>
                              <span style={{ fontFamily: "'DM Mono', monospace", color: "#8b949e" }}>{f.calories} cal ({Math.round(pct)}%)</span>
                            </div>
                            <div style={{ height: 4, background: "rgba(255,255,255,0.06)", borderRadius: 2, overflow: "hidden" }}>
                              <div style={{ height: "100%", width: `${pct}%`, background: pct > 40 ? "#f85149" : pct > 20 ? "#d29922" : "#3fb950", borderRadius: 2 }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </>)}
          </div>
        )}

        {/* ─── SETTINGS ─── */}
        {view === "settings" && (
          <div className="fade-in">
            <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 20 }}>Settings</div>
            <div className="card">
              <label className="lbl">Name</label>
              <input className="inp" value={profile.name} onChange={e => updateProfile({ ...profile, name: e.target.value })} style={{ marginBottom: 14 }} />
              <label className="lbl">Target weight (kg)</label>
              <input className="inp" type="number" inputMode="decimal" step="0.1" value={profile.targetWeight} onChange={e => updateProfile({ ...profile, targetWeight: parseFloat(e.target.value) || 0 })} style={{ marginBottom: 14 }} />
              <label className="lbl">Height (cm)</label>
              <input className="inp" type="number" inputMode="numeric" value={profile.heightCm} onChange={e => updateProfile({ ...profile, heightCm: parseFloat(e.target.value) || 0 })} style={{ marginBottom: 14 }} />
              <label className="lbl">Age</label>
              <input className="inp" type="number" inputMode="numeric" value={profile.age} onChange={e => updateProfile({ ...profile, age: parseInt(e.target.value) || 0 })} style={{ marginBottom: 14 }} />
              <label className="lbl">Activity multiplier</label>
              <div className="radio-row" style={{ flexWrap: "wrap" }}>
                {[{ v: 1.2, l: "Sedentary" }, { v: 1.4, l: "Light" }, { v: 1.6, l: "Moderate" }, { v: 1.8, l: "Very active" }].map(a => (
                  <button key={a.v} className={profile.activityMultiplier === a.v ? "active" : ""} onClick={() => updateProfile({ ...profile, activityMultiplier: a.v })}>{a.l}</button>
                ))}
              </div>
            </div>
            <div className="card" style={{ borderColor: "rgba(248,81,73,0.15)" }}>
              <div style={{ fontSize: 14, fontWeight: 600, color: "#f85149", marginBottom: 8 }}>Danger Zone</div>
              <p style={{ fontSize: 12, color: "#8b949e", marginBottom: 12 }}>This will permanently delete all your data.</p>
              <button className="btn" style={{ background: "rgba(248,81,73,0.1)", color: "#f85149", border: "1px solid rgba(248,81,73,0.2)" }} onClick={() => {
                if (confirm("Delete all data? This can't be undone.")) resetAll();
              }}>Reset Everything</button>
            </div>
          </div>
        )}
      </div>

      {/* ─── BOTTOM NAV ─── */}
      <div className="nav">
        <button className={`nav-btn ${view === "dashboard" ? "active" : ""}`} onClick={() => setView("dashboard")}>
          <span className="nav-icon">📊</span> Home
        </button>
        <button className={`nav-btn ${view === "log" ? "active" : ""}`} onClick={() => setView("log")}>
          <span className="nav-icon">✏️</span> Log
        </button>
        <button className={`nav-btn ${view === "insights" ? "active" : ""}`} onClick={() => setView("insights")}>
          <span className="nav-icon">🔍</span> Habits
        </button>
        <button className={`nav-btn ${view === "history" ? "active" : ""}`} onClick={() => setView("history")}>
          <span className="nav-icon">📋</span> History
        </button>
        <button className={`nav-btn ${view === "settings" ? "active" : ""}`} onClick={() => setView("settings")}>
          <span className="nav-icon">⚙️</span> Settings
        </button>
      </div>
    </div>
  );
}
