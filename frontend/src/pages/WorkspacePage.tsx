import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useTeam } from '../context/TeamContext';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { initializeSocket, joinDocument, leaveDocument, sendOperation } from '../utils/socket';
import { Header } from '../components/layout/Header';
import { Sidebar } from '../components/layout/Sidebar';
import { DocumentEditor } from '../components/editor/Editor';
import { Block, Collaborator, Document as DocumentType, SaveStatus } from '../types';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { FileText, Plus, Star, Clock } from 'lucide-react';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';

interface DocTreeNode {
  id: string;
  title: string;
  parent_id?: string;
  is_starred: boolean;
  children?: DocTreeNode[];
}

function WorkspacePage() {
  const { teamId, documentId } = useParams<{ teamId: string; documentId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { state: teamState, loadTeams, selectTeam } = useTeam();
  const { state: authState } = useAuth();

  const [docTree, setDocTree] = useState<DocTreeNode[]>([]);
  const [currentDoc, setCurrentDoc] = useState<DocumentType | null>(null);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [recentDocs, setRecentDocs] = useState<DocumentType[]>([]);
  const [starredDocs, setStarredDocs] = useState<DocumentType[]>([]);

  const view = new URLSearchParams(location.search).get('view');
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const socketRef = useRef<any>(null);

  const loadDocumentTree = useCallback(async () => {
    if (!teamId) return;
    try {
      const response = await api.get(`/workspace/${teamId}/tree`);
      setDocTree(response.data.data.tree || []);
    } catch (error) {
      toast.error('加载文档树失败');
    }
  }, [teamId]);

  const loadRecentDocs = useCallback(async () => {
    if (!teamId) return;
    try {
      const response = await api.get(`/workspace/${teamId}/recent`);
      setRecentDocs(response.data.data.documents || []);
    } catch (error) {
    }
  }, [teamId]);

  const loadStarredDocs = useCallback(async () => {
    if (!teamId) return;
    try {
      const response = await api.get(`/workspace/${teamId}/starred`);
      setStarredDocs(response.data.data.documents || []);
    } catch (error) {
    }
  }, [teamId]);

  const loadDocument = useCallback(async () => {
    if (!teamId || !documentId) return;
    setLoading(true);
    try {
      const response = await api.get(`/workspace/${teamId}/documents/${documentId}`);
      setCurrentDoc(response.data.data.document);
      setSaveStatus('saved');
    } catch (error) {
      toast.error('加载文档失败');
    } finally {
      setLoading(false);
    }
  }, [teamId, documentId]);

  useEffect(() => {
    if (!authState.user || socketRef.current) return;
    socketRef.current = initializeSocket(authState.user);

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
    };
  }, [authState.user]);

  useEffect(() => {
    if (!socketRef.current || !documentId || !authState.user) return;

    joinDocument(socketRef.current, documentId, authState.user.id, authState.user.name);

    socketRef.current.on('collaborators', (data: Collaborator[]) => {
      setCollaborators(data);
    });

    socketRef.current.on('collaborator-joined', (data: Collaborator) => {
      setCollaborators((prev) => [...prev, data]);
    });

    socketRef.current.on('collaborator-left', (userId: string) => {
      setCollaborators((prev) => prev.filter((c) => c.id !== userId));
    });

    socketRef.current.on('operation', (data: { operation: any; userId: string }) => {
    });

    return () => {
      if (socketRef.current && documentId && authState.user) {
        leaveDocument(socketRef.current, documentId, authState.user.id);
      }
    };
  }, [socketRef.current, documentId, authState.user]);

  useEffect(() => {
    if (teamId) {
      const team = teamState.teams.find((t) => t.id === teamId);
      if (team) {
        selectTeam(team);
      }
      loadDocumentTree();
      loadRecentDocs();
      loadStarredDocs();
    }
  }, [teamId, teamState.teams, selectTeam, loadDocumentTree, loadRecentDocs, loadStarredDocs]);

  useEffect(() => {
    if (documentId) {
      loadDocument();
    } else {
      setCurrentDoc(null);
      setLoading(false);
    }
  }, [documentId, loadDocument]);

  const handleTitleChange = useCallback((title: string) => {
    setCurrentDoc((prev) => (prev ? { ...prev, title } : prev));
    setSaveStatus('unsaved');
    scheduleSave();
  }, []);

  const handleBlocksChange = useCallback((blocks: Block[]) => {
    setCurrentDoc((prev) => (prev ? { ...prev, blocks } : prev));
    setSaveStatus('unsaved');
    scheduleSave();
  }, []);

  const scheduleSave = useCallback(() => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(() => {
      saveDocument();
    }, 2000);
  }, []);

  const saveDocument = useCallback(async () => {
    if (!currentDoc || !teamId) return;

    setSaveStatus('saving');

    try {
      await api.put(`/workspace/${teamId}/documents/${currentDoc.id}`, {
        title: currentDoc.title,
        blocks: currentDoc.blocks,
      });
      setSaveStatus('saved');
      loadDocumentTree();
    } catch (error) {
      setSaveStatus('unsaved');
      toast.error('保存失败');
    }
  }, [currentDoc, teamId, loadDocumentTree]);

  const handleSelectDoc = (docId: string) => {
    navigate(`/workspace/${teamId}/document/${docId}`);
  };

  const renderEmptyState = () => {
    if (view === 'starred') {
      return (
        <div className="flex flex-col items-center justify-center h-full text-gray-500">
          <Star className="w-16 h-16 mb-4 text-gray-300" />
          <h3 className="text-lg font-medium mb-2">暂无收藏文档</h3>
          <p className="text-sm">收藏的文档将显示在这里</p>
        </div>
      );
    }

    if (view === 'recent') {
      return (
        <div className="flex flex-col items-center justify-center h-full text-gray-500">
          <Clock className="w-16 h-16 mb-4 text-gray-300" />
          <h3 className="text-lg font-medium mb-2">暂无最近文档</h3>
          <p className="text-sm">打开的文档将显示在这里</p>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-500">
        <FileText className="w-16 h-16 mb-4 text-gray-300" />
        <h3 className="text-lg font-medium mb-2">选择或创建文档</h3>
        <p className="text-sm mb-4">从左侧文档树选择文档开始编辑</p>
      </div>
    );
  };

  const renderList = (docs: DocumentType[]) => {
    if (docs.length === 0) {
      return renderEmptyState();
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-6">
        {docs.map((doc) => (
          <div
            key={doc.id}
            onClick={() => handleSelectDoc(doc.id)}
            className="bg-white border border-gray-200 rounded-xl p-4 cursor-pointer hover:shadow-md transition-shadow"
          >
            <div className="flex items-start justify-between mb-2">
              <FileText className="w-5 h-5 text-primary-600" />
              {doc.is_starred && <Star className="w-4 h-4 text-yellow-500 fill-yellow-500" />}
            </div>
            <h3 className="font-medium text-gray-900 mb-1 truncate">{doc.title}</h3>
            <p className="text-sm text-gray-500">
              最后编辑于 {dayjs(doc.updated_at).format('YYYY-MM-DD HH:mm')}
            </p>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <Header />

      <div className="flex-1 flex overflow-hidden">
        <Sidebar
          teamId={teamId || ''}
          documents={docTree}
          currentDocId={documentId}
          onSelectDoc={handleSelectDoc}
          onRefresh={loadDocumentTree}
        />

        <main className="flex-1 overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <LoadingSpinner />
            </div>
          ) : currentDoc ? (
            <DocumentEditor
              blocks={currentDoc.blocks}
              title={currentDoc.title}
              onTitleChange={handleTitleChange}
              onBlocksChange={handleBlocksChange}
              saveStatus={saveStatus}
              collaborators={collaborators}
            />
          ) : view === 'starred' ? (
            renderList(starredDocs)
          ) : view === 'recent' ? (
            renderList(recentDocs)
          ) : (
            renderEmptyState()
          )}
        </main>
      </div>
    </div>
  );
}

export default WorkspacePage;
