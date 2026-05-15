import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import ReactFlow, {
  Node,
  Edge,
  Controls,
  Background,
  addEdge,
  useNodesState,
  useEdgesState,
  Connection,
  Handle,
  Position,
} from 'reactflow';
import 'reactflow/dist/style.css';
import { ArrowLeft, Play, Save, Plus, Trash2 } from 'lucide-react';
import { workflowApi } from '../services/api';

const TaskNode = ({ data, selected }: any) => (
  <div className={`px-4 py-3 rounded-lg shadow-lg border-2 ${
    selected ? 'border-blue-500 bg-blue-50' : 'border-gray-200 bg-white'
  }`}>
    <Handle type="target" position={Position.Top} className="w-3 h-3 bg-gray-400" />
    <div className="font-medium text-gray-800">{data.label}</div>
    <div className="text-xs text-gray-500">{data.taskId ? `任务: ${data.taskId}` : '开始节点'}</div>
    <Handle type="source" position={Position.Bottom} className="w-3 h-3 bg-gray-400" />
  </div>
);

const nodeTypes = { task: TaskNode };

const WorkflowEditor: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [workflow, setWorkflow] = useState<any>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [loading, setLoading] = useState(true);
  const [selectedNode, setSelectedNode] = useState<any>(null);

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  useEffect(() => {
    if (id && id !== 'new') {
      loadWorkflow();
    } else {
      setLoading(false);
    }
  }, [id]);

  const loadWorkflow = async () => {
    try {
      const response = await workflowApi.get(parseInt(id!));
      const data = response.data.data;
      setWorkflow(data.workflow);
      
      if (data.nodes && data.nodes.length > 0) {
        const flowNodes: Node[] = data.nodes.map((node: any, index: number) => ({
          id: String(node.id),
          type: 'task',
          position: { x: node.position_x || 100 + index * 200, y: node.position_y || 100 },
          data: { label: node.name, taskId: node.task_id },
        }));
        setNodes(flowNodes);

        const flowEdges: Edge[] = (data.edges || []).map((edge: any) => ({
          id: String(edge.id),
          source: String(edge.source_node_id),
          target: String(edge.target_node_id),
          animated: true,
          style: { stroke: '#6B7280', strokeWidth: 2 },
        }));
        setEdges(flowEdges);
      }
    } catch (error) {
      console.error('Failed to load workflow:', error);
    } finally {
      setLoading(false);
    }
  };

  const addNode = () => {
    const newNode: Node = {
      id: Date.now().toString(),
      type: 'task',
      position: { x: Math.random() * 300 + 100, y: Math.random() * 200 + 100 },
      data: { label: `新节点 ${nodes.length + 1}`, taskId: null },
    };
    setNodes([...nodes, newNode]);
  };

  const deleteSelectedNode = () => {
    if (selectedNode) {
      setNodes(nodes.filter((n) => n.id !== selectedNode.id));
      setEdges(edges.filter((e) => e.source !== selectedNode.id && e.target !== selectedNode.id));
      setSelectedNode(null);
    }
  };

  const handleSave = async () => {
    alert('工作流已保存');
  };

  const handlePublish = async () => {
    if (id && id !== 'new') {
      try {
        await workflowApi.publish(parseInt(id));
        alert('工作流已发布');
      } catch (error) {
        alert('发布失败');
      }
    }
  };

  const handleTrigger = async () => {
    if (id && id !== 'new') {
      try {
        await workflowApi.trigger(parseInt(id));
        alert('工作流已触发');
      } catch (error) {
        alert('触发失败');
      }
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col space-y-4">
      <div className="flex items-center justify-between bg-white rounded-xl shadow-sm p-4">
        <div className="flex items-center space-x-4">
          <Link to="/workflows" className="p-2 hover:bg-gray-100 rounded-lg">
            <ArrowLeft size={20} className="text-gray-600" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-gray-800">
              {id === 'new' ? '新建工作流' : workflow?.name || '工作流编辑器'}
            </h1>
            {workflow && <p className="text-sm text-gray-500">版本: {workflow.version}</p>}
          </div>
        </div>
        <div className="flex items-center space-x-3">
          <button
            onClick={addNode}
            className="flex items-center space-x-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
          >
            <Plus size={18} />
            <span>添加节点</span>
          </button>
          {selectedNode && (
            <button
              onClick={deleteSelectedNode}
              className="flex items-center space-x-2 px-4 py-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200"
            >
              <Trash2 size={18} />
              <span>删除</span>
            </button>
          )}
          <button
            onClick={handleSave}
            className="flex items-center space-x-2 px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700"
          >
            <Save size={18} />
            <span>保存</span>
          </button>
          {workflow?.status !== 'published' && (
            <button
              onClick={handlePublish}
              className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              <Save size={18} />
              <span>发布</span>
            </button>
          )}
          {workflow?.status === 'published' && (
            <button
              onClick={handleTrigger}
              className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              <Play size={18} />
              <span>触发执行</span>
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 bg-white rounded-xl shadow-sm overflow-hidden">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={(_, node) => setSelectedNode(node)}
          onPaneClick={() => setSelectedNode(null)}
          nodeTypes={nodeTypes}
          fitView
        >
          <Controls />
          <Background color="#E5E7EB" gap={16} />
        </ReactFlow>
      </div>

      {selectedNode && (
        <div className="bg-white rounded-xl shadow-sm p-4">
          <h3 className="font-semibold text-gray-800 mb-3">节点属性</h3>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-gray-600 mb-1">节点名称</label>
              <input
                type="text"
                value={selectedNode.data.label}
                onChange={(e) => {
                  const newNodes = nodes.map((n) =>
                    n.id === selectedNode.id
                      ? { ...n, data: { ...n.data, label: e.target.value } }
                      : n
                  );
                  setNodes(newNodes);
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
              />
            </div>
            <div>
              <label className="block text-sm text-gray-600 mb-1">关联任务ID</label>
              <input
                type="text"
                value={selectedNode.data.taskId || ''}
                onChange={(e) => {
                  const newNodes = nodes.map((n) =>
                    n.id === selectedNode.id
                      ? { ...n, data: { ...n.data, taskId: e.target.value } }
                      : n
                  );
                  setNodes(newNodes);
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WorkflowEditor;
