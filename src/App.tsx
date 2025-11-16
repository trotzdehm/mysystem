import React, { useState, useReducer } from "react";
import {
  CheckCircle,
  Circle,
  ChevronUp,
  ChevronDown,
  Trash2,
  Edit2,
  Plus,
  X,
} from "lucide-react";

// ============================================================================
// TYPES AND INTERFACES
// ============================================================================

interface Habit {
  id: number;
  title: string;
  date: string;
  description: string;
  activities: Activity[];
  nextActivityId: number;
}

interface Activity {
  id: number;
  date: string;
  description: string;
}

interface State {
  habits: Habit[];
  nextHabitId: number;
  eventLog: Event[];
}

type Event =
  | {
      type: "HabitAdded";
      habitId: number;
      title: string;
      date: string;
      description: string;
    }
  | {
      type: "ActivityAdded";
      habitId: number;
      activityId: number;
      date: string;
      description: string;
    }
  | {
      type: "HabitPriorityChanged";
      habitId: number;
      oldPosition: number;
      newPosition: number;
    }
  | { type: "HabitDeleted"; habitId: number }
  | { type: "ActivityDeleted"; habitId: number; activityId: number }
  | {
      type: "HabitDescriptionChanged";
      habitId: number;
      oldDescription: string;
      newDescription: string;
    }
  | {
      type: "HabitTitleChanged";
      habitId: number;
      oldTitle: string;
      newTitle: string;
    }
  | {
      type: "ActivityDescriptionChanged";
      habitId: number;
      activityId: number;
      oldDescription: string;
      newDescription: string;
    };

// ============================================================================
// EVENT TYPES
// ============================================================================

const EventTypes = {
  HABIT_ADDED: "HabitAdded",
  ACTIVITY_ADDED: "ActivityAdded",
  HABIT_PRIORITY_CHANGED: "HabitPriorityChanged",
  HABIT_DELETED: "HabitDeleted",
  ACTIVITY_DELETED: "ActivityDeleted",
  HABIT_DESCRIPTION_CHANGED: "HabitDescriptionChanged",
  HABIT_TITLE_CHANGED: "HabitTitleChanged",
  ACTIVITY_DESCRIPTION_CHANGED: "ActivityDescriptionChanged",
} as const;

// ============================================================================
// COMMAND HANDLERS
// ============================================================================

class CommandError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CommandError";
  }
}

const Commands = {
  AddHabit: (
    state: State,
    title: string,
    date: string,
    description: string
  ): Event[] => {
    if (!title || !title.trim()) {
      throw new CommandError("Title cannot be empty");
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new CommandError("Invalid date format");
    }

    const habitId = state.nextHabitId;
    return [
      {
        type: EventTypes.HABIT_ADDED,
        habitId,
        title,
        date,
        description,
      },
    ];
  },

  AddActivity: (
    state: State,
    habitId: number,
    date: string,
    description: string
  ): Event[] => {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) {
      throw new CommandError(`Habit with id ${habitId} does not exist`);
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new CommandError("Invalid date format");
    }

    const activityId = habit.nextActivityId;
    return [
      {
        type: EventTypes.ACTIVITY_ADDED,
        habitId,
        activityId,
        date,
        description,
      },
    ];
  },

  ChangePriority: (
    state: State,
    habitId: number,
    referenceId: number,
    placement: "before" | "after"
  ): Event[] => {
    const habitIndex = state.habits.findIndex((h) => h.id === habitId);
    const refIndex = state.habits.findIndex((h) => h.id === referenceId);

    if (habitIndex === -1 || refIndex === -1) {
      throw new CommandError("Habit not found");
    }

    if (habitId === referenceId) {
      throw new CommandError("Cannot change priority relative to itself");
    }

    let newPosition: number;
    if (placement === "before") {
      newPosition = refIndex;
    } else {
      newPosition = refIndex + 1;
    }

    if (habitIndex < newPosition) newPosition--;

    if (habitIndex === newPosition) {
      throw new CommandError("No change in position");
    }

    return [
      {
        type: EventTypes.HABIT_PRIORITY_CHANGED,
        habitId,
        oldPosition: habitIndex,
        newPosition,
      },
    ];
  },

  MovePriorityUp: (state: State, habitId: number): Event[] => {
    const habitIndex = state.habits.findIndex((h) => h.id === habitId);
    if (habitIndex === -1) {
      throw new CommandError("Habit not found");
    }
    if (habitIndex === 0) {
      return []; // Idempotent - already at top
    }

    return [
      {
        type: EventTypes.HABIT_PRIORITY_CHANGED,
        habitId,
        oldPosition: habitIndex,
        newPosition: habitIndex - 1,
      },
    ];
  },

  MovePriorityDown: (state: State, habitId: number): Event[] => {
    const habitIndex = state.habits.findIndex((h) => h.id === habitId);
    if (habitIndex === -1) {
      throw new CommandError("Habit not found");
    }
    if (habitIndex === state.habits.length - 1) {
      return []; // Idempotent - already at bottom
    }

    return [
      {
        type: EventTypes.HABIT_PRIORITY_CHANGED,
        habitId,
        oldPosition: habitIndex,
        newPosition: habitIndex + 1,
      },
    ];
  },

  DeleteHabit: (state: State, habitId: number): Event[] => {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) {
      return []; // Idempotent
    }

    return [
      {
        type: EventTypes.HABIT_DELETED,
        habitId,
      },
    ];
  },

  DeleteActivity: (
    state: State,
    habitId: number,
    activityId: number
  ): Event[] => {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) {
      return []; // Idempotent
    }

    const activity = habit.activities.find((a) => a.id === activityId);
    if (!activity) {
      return []; // Idempotent
    }

    return [
      {
        type: EventTypes.ACTIVITY_DELETED,
        habitId,
        activityId,
      },
    ];
  },

  ChangeHabitDescription: (
    state: State,
    habitId: number,
    newDescription: string
  ): Event[] => {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) {
      throw new CommandError("Habit not found");
    }

    if (habit.description === newDescription) {
      return []; // Idempotent
    }

    return [
      {
        type: EventTypes.HABIT_DESCRIPTION_CHANGED,
        habitId,
        oldDescription: habit.description,
        newDescription,
      },
    ];
  },

  ChangeHabitTitle: (
    state: State,
    habitId: number,
    newTitle: string
  ): Event[] => {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) {
      throw new CommandError("Habit not found");
    }

    if (!newTitle || !newTitle.trim()) {
      throw new CommandError("Title cannot be empty");
    }

    if (habit.title === newTitle) {
      return []; // Idempotent
    }

    return [
      {
        type: EventTypes.HABIT_TITLE_CHANGED,
        habitId,
        oldTitle: habit.title,
        newTitle,
      },
    ];
  },

  ChangeActivityDescription: (
    state: State,
    habitId: number,
    activityId: number,
    newDescription: string
  ): Event[] => {
    const habit = state.habits.find((h) => h.id === habitId);
    if (!habit) {
      throw new CommandError("Habit not found");
    }

    const activity = habit.activities.find((a) => a.id === activityId);
    if (!activity) {
      throw new CommandError("Activity not found");
    }

    if (activity.description === newDescription) {
      return []; // Idempotent
    }

    return [
      {
        type: EventTypes.ACTIVITY_DESCRIPTION_CHANGED,
        habitId,
        activityId,
        oldDescription: activity.description,
        newDescription,
      },
    ];
  },
};

// ============================================================================
// EVENT STORE & PROJECTOR
// ============================================================================

const initialState: State = {
  habits: [],
  nextHabitId: 1,
  eventLog: [],
};

function projectEvent(state: State, event: Event): State {
  const newState = { ...state, eventLog: [...state.eventLog, event] };

  switch (event.type) {
    case EventTypes.HABIT_ADDED:
      return {
        ...newState,
        habits: [
          ...newState.habits,
          {
            id: event.habitId,
            title: event.title,
            date: event.date,
            description: event.description,
            activities: [],
            nextActivityId: 1,
          },
        ],
        nextHabitId: newState.nextHabitId + 1,
      };

    case EventTypes.ACTIVITY_ADDED:
      return {
        ...newState,
        habits: newState.habits.map((h) =>
          h.id === event.habitId
            ? {
                ...h,
                activities: [
                  ...h.activities,
                  {
                    id: event.activityId,
                    date: event.date,
                    description: event.description,
                  },
                ],
                nextActivityId: h.nextActivityId + 1,
              }
            : h
        ),
      };

    case EventTypes.HABIT_PRIORITY_CHANGED:
      const habits = [...newState.habits];
      const [habit] = habits.splice(event.oldPosition, 1);
      habits.splice(event.newPosition, 0, habit);
      return { ...newState, habits };

    case EventTypes.HABIT_DELETED:
      return {
        ...newState,
        habits: newState.habits.filter((h) => h.id !== event.habitId),
      };

    case EventTypes.ACTIVITY_DELETED:
      return {
        ...newState,
        habits: newState.habits.map((h) =>
          h.id === event.habitId
            ? {
                ...h,
                activities: h.activities.filter(
                  (a) => a.id !== event.activityId
                ),
              }
            : h
        ),
      };

    case EventTypes.HABIT_DESCRIPTION_CHANGED:
      return {
        ...newState,
        habits: newState.habits.map((h) =>
          h.id === event.habitId
            ? { ...h, description: event.newDescription }
            : h
        ),
      };

    case EventTypes.HABIT_TITLE_CHANGED:
      return {
        ...newState,
        habits: newState.habits.map((h) =>
          h.id === event.habitId ? { ...h, title: event.newTitle } : h
        ),
      };

    case EventTypes.ACTIVITY_DESCRIPTION_CHANGED:
      return {
        ...newState,
        habits: newState.habits.map((h) =>
          h.id === event.habitId
            ? {
                ...h,
                activities: h.activities.map((a) =>
                  a.id === event.activityId
                    ? { ...a, description: event.newDescription }
                    : a
                ),
              }
            : h
        ),
      };

    default:
      return newState;
  }
}

type Action = { type: "EXECUTE_COMMAND"; command: (state: State) => Event[] };

function reducer(state: State, action: Action): State {
  if (action.type === "EXECUTE_COMMAND") {
    try {
      const events = action.command(state);
      let newState = state;
      events.forEach((event) => {
        newState = projectEvent(newState, event);
      });
      return newState;
    } catch (error) {
      if (error instanceof CommandError) {
        console.error("Command failed:", error.message);
        return state;
      }
      throw error;
    }
  }
  return state;
}

// ============================================================================
// UI COMPONENTS
// ============================================================================

export default function HabitTracker() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [newHabit, setNewHabit] = useState({ title: "", description: "" });
  const [editingHabit, setEditingHabit] = useState<number | null>(null);
  const [showEventLog, setShowEventLog] = useState(false);

  const executeCommand = (commandFn: (state: State) => Event[]) => {
    dispatch({ type: "EXECUTE_COMMAND", command: commandFn });
  };

  const addHabit = () => {
    if (!newHabit.title.trim()) return;

    executeCommand((state) =>
      Commands.AddHabit(
        state,
        newHabit.title,
        new Date().toISOString().split("T")[0],
        newHabit.description
      )
    );
    setNewHabit({ title: "", description: "" });
  };

  const addActivity = (habitId: number) => {
    executeCommand((state) =>
      Commands.AddActivity(
        state,
        habitId,
        new Date().toISOString().split("T")[0],
        "Completed"
      )
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-3xl font-bold text-gray-800">Habit Tracker</h1>
            <button
              onClick={() => setShowEventLog(!showEventLog)}
              className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
            >
              {showEventLog ? "Hide" : "Show"} Event Log (
              {state.eventLog.length})
            </button>
          </div>

          {/* Add New Habit */}
          <div className="bg-gradient-to-r from-indigo-50 to-blue-50 rounded-lg p-4 mb-6">
            <h2 className="text-lg font-semibold text-gray-700 mb-3">
              Add New Habit
            </h2>
            <div className="flex flex-col gap-3">
              <input
                type="text"
                placeholder="Habit title..."
                value={newHabit.title}
                onChange={(e) =>
                  setNewHabit({ ...newHabit, title: e.target.value })
                }
                onKeyPress={(e) => e.key === "Enter" && addHabit()}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <input
                type="text"
                placeholder="Description (optional)..."
                value={newHabit.description}
                onChange={(e) =>
                  setNewHabit({ ...newHabit, description: e.target.value })
                }
                onKeyPress={(e) => e.key === "Enter" && addHabit()}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                onClick={addHabit}
                className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2"
              >
                <Plus size={20} /> Add Habit
              </button>
            </div>
          </div>

          {/* Habits List */}
          {state.habits.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <p className="text-lg">No habits yet. Create your first one!</p>
            </div>
          ) : (
            <div className="space-y-4">
              {state.habits.map((habit, index) => (
                <div
                  key={habit.id}
                  className="border border-gray-200 rounded-lg p-4 bg-white hover:shadow-md transition-shadow"
                >
                  {editingHabit === habit.id ? (
                    <div className="space-y-3">
                      <input
                        type="text"
                        defaultValue={habit.title}
                        onBlur={(e) => {
                          executeCommand((state) =>
                            Commands.ChangeHabitTitle(
                              state,
                              habit.id,
                              e.target.value
                            )
                          );
                          setEditingHabit(null);
                        }}
                        onKeyPress={(
                          e: React.KeyboardEvent<HTMLInputElement>
                        ) => {
                          if (e.key === "Enter") {
                            executeCommand((state) =>
                              Commands.ChangeHabitTitle(
                                state,
                                habit.id,
                                e.currentTarget.value
                              )
                            );
                            setEditingHabit(null);
                          }
                        }}
                        autoFocus
                        className="w-full px-3 py-2 border border-indigo-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <textarea
                        defaultValue={habit.description}
                        onBlur={(e) => {
                          executeCommand((state) =>
                            Commands.ChangeHabitDescription(
                              state,
                              habit.id,
                              e.target.value
                            )
                          );
                        }}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        rows={2}
                      />
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-medium text-gray-500">
                              #{index + 1}
                            </span>
                            <h3 className="text-xl font-semibold text-gray-800">
                              {habit.title}
                            </h3>
                          </div>
                          {habit.description && (
                            <p className="text-gray-600 mt-1 ml-8">
                              {habit.description}
                            </p>
                          )}
                          <p className="text-sm text-gray-500 mt-1 ml-8">
                            Created: {habit.date}
                          </p>
                        </div>

                        <div className="flex gap-2">
                          <button
                            onClick={() =>
                              executeCommand((state) =>
                                Commands.MovePriorityUp(state, habit.id)
                              )
                            }
                            disabled={index === 0}
                            className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg disabled:opacity-30"
                            title="Move up"
                          >
                            <ChevronUp size={20} />
                          </button>
                          <button
                            onClick={() =>
                              executeCommand((state) =>
                                Commands.MovePriorityDown(state, habit.id)
                              )
                            }
                            disabled={index === state.habits.length - 1}
                            className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg disabled:opacity-30"
                            title="Move down"
                          >
                            <ChevronDown size={20} />
                          </button>
                          <button
                            onClick={() => setEditingHabit(habit.id)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"
                            title="Edit"
                          >
                            <Edit2 size={20} />
                          </button>
                          <button
                            onClick={() =>
                              executeCommand((state) =>
                                Commands.DeleteHabit(state, habit.id)
                              )
                            }
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                            title="Delete"
                          >
                            <Trash2 size={20} />
                          </button>
                        </div>
                      </div>

                      {/* Activities */}
                      <div className="ml-8 mt-4">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-sm font-semibold text-gray-700">
                            Activities ({habit.activities.length})
                          </h4>
                          <button
                            onClick={() => addActivity(habit.id)}
                            className="px-3 py-1 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700 transition-colors flex items-center gap-1"
                          >
                            <Plus size={16} /> Log Activity
                          </button>
                        </div>

                        {habit.activities.length === 0 ? (
                          <p className="text-sm text-gray-500 italic">
                            No activities logged yet
                          </p>
                        ) : (
                          <div className="space-y-2">
                            {habit.activities.map((activity) => (
                              <div
                                key={activity.id}
                                className="flex items-center justify-between bg-gray-50 rounded p-2"
                              >
                                <div className="flex items-center gap-2">
                                  <CheckCircle
                                    size={16}
                                    className="text-green-600"
                                  />
                                  <span className="text-sm text-gray-700">
                                    {activity.description}
                                  </span>
                                  <span className="text-xs text-gray-500">
                                    • {activity.date}
                                  </span>
                                </div>
                                <button
                                  onClick={() =>
                                    executeCommand((state) =>
                                      Commands.DeleteActivity(
                                        state,
                                        habit.id,
                                        activity.id
                                      )
                                    )
                                  }
                                  className="p-1 text-red-600 hover:bg-red-50 rounded"
                                >
                                  <X size={16} />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Event Log */}
        {showEventLog && (
          <div className="bg-white rounded-xl shadow-lg p-6">
            <h2 className="text-2xl font-bold text-gray-800 mb-4">Event Log</h2>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {state.eventLog.map((event, index) => (
                <div
                  key={index}
                  className="bg-gray-50 rounded p-3 text-sm font-mono"
                >
                  <div className="font-semibold text-indigo-600 mb-1">
                    #{index + 1}: {event.type}
                  </div>
                  <pre className="text-xs text-gray-600 overflow-x-auto">
                    {JSON.stringify(event, null, 2)}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
