// ════════════════════════════════════════════════════════════
//  SERPENT POMODORO — Background Script
//  Mantiene el timer activo aunque el popup esté cerrado.
//  Usa browser.alarms para disparar eventos en el futuro y
//  browser.notifications para avisar al usuario.
//  Ramon Perez · UOC PEC3
// ════════════════════════════════════════════════════════════

const ALARM_END     = 'pomodoro-end';
const ALARM_WARNING = 'pomodoro-warning';
const WARNING_SECS  = 5 * 60; // avisar 5 min antes del fin

// ── Estado por defecto ─────────────────────────────────────
const DEFAULT_STATE = {
  mode: 'study',
  running: false,
  totalSessions: 3,
  studyMinutes: 25,
  breakMinutes: 5,
  currentSession: 1,
  timeLeft: 25 * 60,   // segundos restantes (cuando está pausado)
  endTime: null,       // timestamp absoluto de cuando acaba (cuando corre)
  sessionStart: null,
  history: []
};

let state = { ...DEFAULT_STATE };

// ── Tareas (clave: 'serpentTasks') ────────────────────────
let tasksData = { tasks: [], categories: [] };

// ── Objetivos diarios (clave: 'serpentGoals') ─────────────
let goalsData = {
  targetPomodoros: 6,
  todayDate:       '',
  completedToday:  0,
  streak:          0,
  lastActiveDate:  ''
};

// ════════════════════════════════════════════════════════════
//  ARRANQUE: recuperar estado guardado
// ════════════════════════════════════════════════════════════
browser.storage.local.get(['pomodoroState', 'serpentTasks', 'serpentGoals']).then(data => {
  if (data.pomodoroState) {
    state = { ...DEFAULT_STATE, ...data.pomodoroState };
  }
  if (data.serpentTasks) tasksData = data.serpentTasks;
  if (data.serpentGoals) goalsData = data.serpentGoals;
  checkGoalsDate();

  // Si estaba corriendo, revisar si la sesión terminó mientras el navegador
  // estuvo cerrado, o bien reprogramar las alarmas perdidas
  if (state.running && state.endTime) {
    let now = Date.now();
    if (now >= state.endTime) {
      state.timeLeft = 0;
      handleTimerEnd();
    } else {
      scheduleAlarms(state.endTime - now);
    }
  }
});


// ════════════════════════════════════════════════════════════
//  HELPERS
// ════════════════════════════════════════════════════════════
function getTimeLeft() {
  if (state.running && state.endTime) {
    return Math.max(0, Math.round((state.endTime - Date.now()) / 1000));
  }
  return state.timeLeft;
}

function getPublicState() {
  return { ...state, timeLeft: getTimeLeft() };
}

function saveState() {
  browser.storage.local.set({ pomodoroState: { ...state, timeLeft: getTimeLeft() } });
}

function notifyPopup(extra) {
  browser.runtime.sendMessage({ action: 'stateUpdate', state: getPublicState(), ...extra })
    .catch(() => {}); // el popup puede estar cerrado, ignorar error
}

function scheduleAlarms(remainingMs) {
  browser.alarms.clearAll();

  // Alarma principal: fin de la fase actual
  browser.alarms.create(ALARM_END, { when: Date.now() + remainingMs });

  // Alarma de aviso: 5 min antes (solo en sesiones de estudio mayores de 5 min)
  if (state.mode === 'study' && remainingMs > WARNING_SECS * 1000) {
    browser.alarms.create(ALARM_WARNING, {
      when: Date.now() + remainingMs - WARNING_SECS * 1000
    });
  }
}

function showNotification(title, message) {
  browser.notifications.create({
    type: 'basic',
    iconUrl: browser.runtime.getURL('icons/icon-96.png'),
    title: title,
    message: message
  });
}

function saveTasks() {
  browser.storage.local.set({ serpentTasks: tasksData });
}

function saveGoals() {
  browser.storage.local.set({ serpentGoals: goalsData });
}

function checkGoalsDate() {
  const today = new Date().toLocaleDateString('es-ES');
  if (goalsData.todayDate !== today) {
    goalsData.todayDate      = today;
    goalsData.completedToday = 0;
    saveGoals();
  }
}

function incrementGoal() {
  checkGoalsDate();
  const today     = new Date().toLocaleDateString('es-ES');
  const yesterday = new Date(Date.now() - 86400000).toLocaleDateString('es-ES');

  // Primera sesin del da: actualizar racha
  if (goalsData.completedToday === 0) {
    if (goalsData.lastActiveDate === yesterday) {
      goalsData.streak++;
    } else if (goalsData.lastActiveDate !== today) {
      goalsData.streak = 1;
    }
    goalsData.lastActiveDate = today;
  }

  goalsData.completedToday++;
  saveGoals();
  // Notificar al popup (si está abierto)
  notifyPopup({ goalsUpdate: { ...goalsData } });
}

function addHistoryEntry(completed) {
  let duration = state.mode === 'study' ? state.studyMinutes : state.breakMinutes;
  state.history.unshift({
    date: new Date().toLocaleString('es-ES', {
      day: '2-digit', month: '2-digit',
      hour: '2-digit', minute: '2-digit'
    }),
    mode: state.mode,
    duration: duration,
    completed: completed
  });
  if (state.history.length > 20) state.history.pop();
}


// ════════════════════════════════════════════════════════════
//  FIN DE FASE: transición estudio → descanso → estudio
// ════════════════════════════════════════════════════════════
function handleTimerEnd() {
  addHistoryEntry(true);
  state.running      = false;
  state.sessionStart = null;

  let alertType = null;

  if (state.mode === 'study') {
    // Incrementar objetivos del día y detener audio ambiental
    incrementGoal();
    ambientEngine.stop();

    if (state.currentSession < state.totalSessions) {
      // Hay más sesiones: pasar a descanso y arrancar automáticamente
      state.mode     = 'break';
      state.timeLeft = state.breakMinutes * 60;
      state.endTime  = Date.now() + state.timeLeft * 1000;
      state.running  = true;
      state.sessionStart = Date.now();
      scheduleAlarms(state.breakMinutes * 60 * 1000);

      showNotification(
        '🐍 ¡Descanso merecido!',
        'Sesión ' + state.currentSession + ' de ' + state.totalSessions +
        ' completada. Tómate ' + state.breakMinutes + ' minutos.'
      );
      alertType = 'studyEnd';
    } else {
      // Última sesión completada → fin de todo el ciclo
      state.currentSession = 1;
      state.mode     = 'study';
      state.timeLeft = state.studyMinutes * 60;
      state.endTime  = null;

      showNotification(
        '🐍 ¡Lo has conseguido!',
        '¡Has completado las ' + state.totalSessions + ' sesiones de estudio! Ssssuperfantástico 🎉'
      );
      alertType = 'allDone';
    }
  } else {
    // Descanso terminado → siguiente sesión de estudio
    state.currentSession++;
    state.mode     = 'study';
    state.timeLeft = state.studyMinutes * 60;
    state.endTime  = Date.now() + state.timeLeft * 1000;
    state.running  = true;
    state.sessionStart = Date.now();
    scheduleAlarms(state.studyMinutes * 60 * 1000);

    showNotification(
      '🐍 ¡A por la sesión ' + state.currentSession + '!',
      'El descanso ha terminado. ¡Ssssigue concentrado!'
    );
    alertType = 'breakEnd';
  }

  saveState();
  notifyPopup({ alertType });
}


// ════════════════════════════════════════════════════════════
//  LISTENER DE ALARMAS
// ════════════════════════════════════════════════════════════
browser.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === ALARM_END) {
    handleTimerEnd();
  } else if (alarm.name === ALARM_WARNING) {
    showNotification(
      '🐍 ¡Ya queda poco, ssssigue!',
      '¡Solo 5 minutos para terminar la sesión! Tú puedessss 💪'
    );
    // Avisar al popup (si está abierto) para mostrar la animación
    notifyPopup({ showWarning: true });
  }
});


// ════════════════════════════════════════════════════════════
//  LISTENER DE MENSAJES DESDE EL POPUP
// ════════════════════════════════════════════════════════════
browser.runtime.onMessage.addListener((message, sender, sendResponse) => {

  switch (message.action) {

    // ── El popup pide el estado actual al abrirse ───────────
    case 'getState':
      sendResponse(getPublicState());
      break;

    // ── El usuario pulsa Iniciar ────────────────────────────
    case 'start':
      if (state.running) { sendResponse(getPublicState()); break; }
      state.endTime      = Date.now() + state.timeLeft * 1000;
      state.running      = true;
      if (!state.sessionStart) state.sessionStart = Date.now();
      scheduleAlarms(state.timeLeft * 1000);
      saveState();
      sendResponse(getPublicState());
      break;

    // ── El usuario pulsa Pausa ──────────────────────────────
    case 'pause':
      if (!state.running) { sendResponse(getPublicState()); break; }
      state.timeLeft = getTimeLeft();
      state.endTime  = null;
      state.running  = false;
      browser.alarms.clearAll();
      saveState();
      sendResponse(getPublicState());
      break;

    // ── El usuario pulsa Reset ──────────────────────────────
    case 'reset':
      if (state.running && state.sessionStart) addHistoryEntry(false);
      browser.alarms.clearAll();
      ambientEngine.stop();
      state.running        = false;
      state.sessionStart   = null;
      state.endTime        = null;
      state.currentSession = 1;
      state.mode           = 'study';
      state.timeLeft       = state.studyMinutes * 60;
      saveState();
      sendResponse(getPublicState());
      break;

    // ── El usuario cambia manualmente modo estudio/descanso ─
    case 'setMode': {
      if (state.running) { sendResponse(getPublicState()); break; }
      let newMode = message.mode === 'break' ? 'break' : 'study';
      state.mode     = newMode;
      state.endTime  = null;
      state.timeLeft = newMode === 'study'
        ? state.studyMinutes * 60
        : state.breakMinutes * 60;
      saveState();
      sendResponse(getPublicState());
      break;
    }

    // ── El popup pide limpiar el historial ─────────────────
    case 'clearHistory':
      state.history = [];
      saveState();
      sendResponse(getPublicState());
      break;

    // ── El popup modifica la configuración ─────────────────
    case 'updateConfig': {
      let wasRunning = state.running;
      if (message.totalSessions !== undefined) {
        state.totalSessions = message.totalSessions;
        if (state.currentSession > state.totalSessions) state.currentSession = 1;
      }
      if (message.studyMinutes !== undefined) {
        state.studyMinutes = message.studyMinutes;
        if (!wasRunning && state.mode === 'study') {
          state.timeLeft = state.studyMinutes * 60;
          state.endTime  = null;
        }
      }
      if (message.breakMinutes !== undefined) {
        state.breakMinutes = message.breakMinutes;
        if (!wasRunning && state.mode === 'break') {
          state.timeLeft = state.breakMinutes * 60;
          state.endTime  = null;
        }
      }
      saveState();
      sendResponse(getPublicState());
      break;
    }

    // ── Tareas: obtener ────────────────────────────────────
    case 'getTasks':
      sendResponse({ ...tasksData });
      break;

    // ── Tareas: añadir ─────────────────────────────────────
    case 'addTask': {
      if (!message.text || !message.text.trim()) { sendResponse({ error: 'empty' }); break; }
      const newTask = {
        id:        Math.random().toString(36).slice(2) + Date.now().toString(36),
        text:      message.text.trim().slice(0, 100),
        category:  message.category || '',
        completed: false,
        createdAt: Date.now()
      };
      tasksData.tasks.unshift(newTask);
      saveTasks();
      sendResponse({ ...tasksData });
      break;
    }

    // ── Tareas: completar/descompletar ─────────────────────
    case 'toggleTask': {
      const tIdx = tasksData.tasks.findIndex(t => t.id === message.id);
      if (tIdx !== -1) tasksData.tasks[tIdx].completed = !tasksData.tasks[tIdx].completed;
      saveTasks();
      sendResponse({ ...tasksData });
      break;
    }

    // ── Tareas: eliminar ───────────────────────────────────
    case 'removeTask':
      tasksData.tasks = tasksData.tasks.filter(t => t.id !== message.id);
      saveTasks();
      sendResponse({ ...tasksData });
      break;

    // ── Categorías: añadir ─────────────────────────────────
    case 'addCategory': {
      const catName = (message.name || '').trim().slice(0, 30);
      if (catName && !tasksData.categories.includes(catName)) {
        tasksData.categories.push(catName);
        saveTasks();
      }
      sendResponse({ ...tasksData });
      break;
    }

    // ── Categorías: eliminar ───────────────────────────────
    case 'removeCategory': {
      tasksData.categories = tasksData.categories.filter(c => c !== message.name);
      // Tareas de esa categoría quedan sin categoría
      tasksData.tasks.forEach(t => { if (t.category === message.name) t.category = ''; });
      saveTasks();
      sendResponse({ ...tasksData });
      break;
    }

    // ── Objetivos: obtener ─────────────────────────────────
    case 'getGoals':
      checkGoalsDate();
      sendResponse({ ...goalsData });
      break;

    // ── Objetivos: cambiar meta diaria ─────────────────────
    case 'setGoalTarget':
      goalsData.targetPomodoros = Math.max(1, Math.min(20, message.target || 6));
      saveGoals();
      sendResponse({ ...goalsData });
      break;

    // ── Audio ambiental: reproducir o alternar ─────────────
    case 'audioPlay':
      if (ambientEngine.current === message.sound) {
        ambientEngine.stop();
      } else {
        ambientEngine.play(message.sound);
      }
      sendResponse(ambientEngine.getState());
      break;

    // ── Audio ambiental: detener ───────────────────────────
    case 'audioStop':
      ambientEngine.stop();
      sendResponse(ambientEngine.getState());
      break;

    // ── Audio ambiental: volumen ───────────────────────────
    case 'audioVolume':
      ambientEngine.setVolume(message.volume);
      sendResponse(ambientEngine.getState());
      break;

    // ── Audio ambiental: estado actual ─────────────────────
    case 'audioState':
      sendResponse(ambientEngine.getState());
      break;

    default:
      sendResponse({ error: 'unknown action' });
  }

  return true; // mantener el canal abierto para respuestas asíncronas
});
