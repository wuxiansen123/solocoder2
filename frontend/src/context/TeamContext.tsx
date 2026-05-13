import React, { createContext, useContext, useReducer, useEffect, ReactNode } from 'react';
import { Team } from '../types';
import { teamApi } from '../services/api';

interface TeamState {
  currentTeam: Team | null;
  teams: Team[];
  isLoading: boolean;
  error: string | null;
}

type TeamAction =
  | { type: 'TEAMS_START' }
  | { type: 'TEAMS_SUCCESS'; payload: Team[] }
  | { type: 'TEAMS_FAILURE'; payload: string }
  | { type: 'SET_CURRENT_TEAM'; payload: Team | null }
  | { type: 'ADD_TEAM'; payload: Team }
  | { type: 'REMOVE_TEAM'; payload: string }
  | { type: 'UPDATE_TEAM'; payload: Team };

const initialState: TeamState = {
  currentTeam: null,
  teams: [],
  isLoading: true,
  error: null,
};

const TeamContext = createContext<{
  state: TeamState;
  loadTeams: () => Promise<void>;
  setCurrentTeam: (team: Team | null) => void;
  createTeam: (name: string, description?: string) => Promise<void>;
  switchTeam: (teamId: string) => void;
} | null>(null);

function teamReducer(state: TeamState, action: TeamAction): TeamState {
  switch (action.type) {
    case 'TEAMS_START':
      return { ...state, isLoading: true, error: null };
    case 'TEAMS_SUCCESS':
      return {
        ...state,
        isLoading: false,
        teams: action.payload,
        currentTeam: state.currentTeam || action.payload[0] || null,
        error: null,
      };
    case 'TEAMS_FAILURE':
      return { ...state, isLoading: false, error: action.payload };
    case 'SET_CURRENT_TEAM':
      return { ...state, currentTeam: action.payload };
    case 'ADD_TEAM':
      return {
        ...state,
        teams: [...state.teams, action.payload],
      };
    case 'REMOVE_TEAM':
      return {
        ...state,
        teams: state.teams.filter((t) => t.id !== action.payload),
        currentTeam: state.currentTeam?.id === action.payload ? null : state.currentTeam,
      };
    case 'UPDATE_TEAM':
      return {
        ...state,
        teams: state.teams.map((t) =>
          t.id === action.payload.id ? action.payload : t
        ),
        currentTeam:
          state.currentTeam?.id === action.payload.id
            ? action.payload
            : state.currentTeam,
      };
    default:
      return state;
  }
}

export function TeamProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(teamReducer, initialState);

  const loadTeams = async () => {
    dispatch({ type: 'TEAMS_START' });
    try {
      const response = await teamApi.getUserTeams();
      if (response.data.success && response.data.data?.teams) {
        dispatch({ type: 'TEAMS_SUCCESS', payload: response.data.data.teams });
      } else {
        dispatch({ type: 'TEAMS_FAILURE', payload: response.data.error || 'Failed to load teams' });
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      dispatch({
        type: 'TEAMS_FAILURE',
        payload: err.response?.data?.error || 'Failed to load teams',
      });
    }
  };

  const setCurrentTeam = (team: Team | null) => {
    dispatch({ type: 'SET_CURRENT_TEAM', payload: team });
  };

  const createTeam = async (name: string, description?: string) => {
    const response = await teamApi.createTeam(name, description);
    if (response.data.success && response.data.data?.team) {
      dispatch({ type: 'ADD_TEAM', payload: response.data.data.team });
    }
  };

  const switchTeam = (teamId: string) => {
    const team = state.teams.find((t) => t.id === teamId);
    if (team) {
      setCurrentTeam(team);
    }
  };

  return (
    <TeamContext.Provider
      value={{ state, loadTeams, setCurrentTeam, createTeam, switchTeam }}
    >
      {children}
    </TeamContext.Provider>
  );
}

export function useTeam() {
  const context = useContext(TeamContext);
  if (!context) {
    throw new Error('useTeam must be used within a TeamProvider');
  }
  return context;
}
