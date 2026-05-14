import React, { createContext, useContext, useReducer, useEffect, useCallback } from 'react';
import { Team } from '../types';
import api from '../utils/api';

interface TeamState {
  teams: Team[];
  currentTeam: Team | null;
  loading: boolean;
}

type TeamAction =
  | { type: 'SET_TEAMS'; payload: Team[] }
  | { type: 'SET_CURRENT_TEAM'; payload: Team }
  | { type: 'ADD_TEAM'; payload: Team }
  | { type: 'UPDATE_TEAM'; payload: Team }
  | { type: 'DELETE_TEAM'; payload: string }
  | { type: 'SET_LOADING'; payload: boolean };

const TeamContext = createContext<{
  state: TeamState;
  loadTeams: () => Promise<void>;
  createTeam: (name: string, description?: string) => Promise<Team>;
  selectTeam: (team: Team) => void;
} | null>(null);

const initialState: TeamState = {
  teams: [],
  currentTeam: null,
  loading: true,
};

function teamReducer(state: TeamState, action: TeamAction): TeamState {
  switch (action.type) {
    case 'SET_TEAMS':
      return {
        ...state,
        teams: action.payload,
        currentTeam: action.payload[0] || null,
        loading: false,
      };
    case 'SET_CURRENT_TEAM':
      return {
        ...state,
        currentTeam: action.payload,
      };
    case 'ADD_TEAM':
      return {
        ...state,
        teams: [...state.teams, action.payload],
      };
    case 'UPDATE_TEAM':
      return {
        ...state,
        teams: state.teams.map(t =>
          t.id === action.payload.id ? action.payload : t
        ),
        currentTeam: state.currentTeam?.id === action.payload.id ? action.payload : state.currentTeam,
      };
    case 'DELETE_TEAM':
      const newTeams = state.teams.filter(t => t.id !== action.payload);
      return {
        ...state,
        teams: newTeams,
        currentTeam: state.currentTeam?.id === action.payload ? newTeams[0] || null : state.currentTeam,
      };
    case 'SET_LOADING':
      return {
        ...state,
        loading: action.payload,
      };
    default:
      return state;
  }
}

export function TeamProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(teamReducer, initialState);

  const loadTeams = useCallback(async () => {
    try {
      const response = await api.get('/teams/my');
      dispatch({ type: 'SET_TEAMS', payload: response.data.data.teams });
    } catch (error) {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  }, []);

  const createTeam = async (name: string, description?: string) => {
    const response = await api.post('/teams', { name, description });
    const team = response.data.data.team;
    dispatch({ type: 'ADD_TEAM', payload: team });
    return team;
  };

  const selectTeam = (team: Team) => {
    dispatch({ type: 'SET_CURRENT_TEAM', payload: team });
  };

  return (
    <TeamContext.Provider value={{ state, loadTeams, createTeam, selectTeam }}>
      {children}
    </TeamContext.Provider>
  );
}

export function useTeam() {
  const context = useContext(TeamContext);
  if (!context) {
    throw new Error('useTeam must be used within TeamProvider');
  }
  return context;
}
