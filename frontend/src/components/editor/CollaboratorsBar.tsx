import React from 'react';
import { Collaborator } from '../../types';
import { Avatar } from '../ui/Avatar';

interface CollaboratorsBarProps {
  collaborators: Collaborator[];
}

export function CollaboratorsBar({ collaborators }: CollaboratorsBarProps) {
  if (collaborators.length === 0) return null;

  return (
    <div className="flex items-center gap-1">
      {collaborators.slice(0, 5).map((collaborator, index) => (
        <div key={collaborator.id} className="relative group">
          <div
            className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-3 h-3 rounded-full border-2 border-white"
            style={{ backgroundColor: collaborator.color }}
          />
          <Avatar
            name={collaborator.name}
            src={collaborator.avatar}
            size="sm"
            className="border-2 border-white"
            style={{
              marginLeft: index > 0 ? '-8px' : '0',
              zIndex: collaborators.length - index,
            }}
          />
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-50">
            {collaborator.name}
          </div>
        </div>
      ))}
      {collaborators.length > 5 && (
        <div
          className="flex items-center justify-center w-8 h-8 rounded-full bg-gray-200 text-gray-600 text-sm font-medium border-2 border-white"
          style={{ marginLeft: '-8px' }}
        >
          +{collaborators.length - 5}
        </div>
      )}
    </div>
  );
}
