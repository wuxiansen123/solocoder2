import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { interviewAPI } from '../services/api';
import { Interview, InterviewQuestion } from '../types';

const InterviewChat: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [interview, setInterview] = useState<Interview | null>(null);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isVideoRecording, setIsVideoRecording] = useState(false);
  const [followUpQuestions, setFollowUpQuestions] = useState<string[]>([]);
  const [codeLanguage, setCodeLanguage] = useState('python');
  const [codeOutput, setCodeOutput] = useState('');
  const [codeError, setCodeError] = useState('');
  const [runningCode, setRunningCode] = useState(false);
  const [showWhiteboard, setShowWhiteboard] = useState(false);
  const [whiteboardData, setWhiteboardData] = useState<string>('');
  const [choiceAnswer, setChoiceAnswer] = useState<string>('');
  const [timer, setTimer] = useState(0);
  const [timerActive, setTimerActive] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [lastPos, setLastPos] = useState({ x: 0, y: 0 });
  const [drawingTool, setDrawingTool] = useState('pen');
  const [videoChunkIndex, setVideoChunkIndex] = useState(0);

  useEffect(() => {
    const fetchData = async () => {
      if (!id) return;
      try {
        const [interviewRes, questionsRes] = await Promise.all([
          interviewAPI.get(parseInt(id)),
          interviewAPI.getQuestions(parseInt(id)),
        ]);
        setInterview(interviewRes.data.data);
        setQuestions(questionsRes.data.data);
        
        const answeredCount = questionsRes.data.data.filter(q => q.status === 'answered').length;
        setCurrentQuestionIndex(answeredCount);
      } catch (error) {
        console.error('Failed to fetch interview:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (timerActive) {
      interval = setInterval(() => {
        setTimer(prev => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timerActive]);

  useEffect(() => {
    scrollToBottom();
  }, [answer, followUpQuestions]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const startTimer = () => {
    setTimer(0);
    setTimerActive(true);
  };

  const stopTimer = () => {
    setTimerActive(false);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const startVideoRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true
      });
      
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      videoChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          videoChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.start(5000);
      setIsVideoRecording(true);
      
      mediaRecorder.onstop = async () => {
        const blob = new Blob(videoChunksRef.current, { type: 'video/webm' });
        await uploadVideoChunk(blob);
        stream.getTracks().forEach(track => track.stop());
      };
    } catch (error) {
      console.error('Failed to start video recording:', error);
    }
  };

  const stopVideoRecording = async () => {
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsVideoRecording(false);
      await uploadVideoChunk(new Blob([]), true);
    }
  };

  const uploadVideoChunk = async (blob: Blob, isLast = false) => {
    if (!id) return;
    try {
      const formData = new FormData();
      formData.append('file', blob, `chunk_${videoChunkIndex}.webm`);
      await interviewAPI.uploadVideo(parseInt(id), formData, videoChunkIndex, isLast);
      setVideoChunkIndex(prev => prev + 1);
    } catch (error) {
      console.error('Failed to upload video chunk:', error);
    }
  };

  const runCode = async () => {
    if (!id || !answer.trim()) return;
    setRunningCode(true);
    setCodeOutput('');
    setCodeError('');

    try {
      const response = await interviewAPI.executeCode(parseInt(id), answer, codeLanguage);
      setCodeOutput(response.data.data.output || '');
      setCodeError(response.data.data.error || '');
    } catch (error) {
      console.error('Failed to run code:', error);
    } finally {
      setRunningCode(false);
    }
  };

  const requestFollowUp = async () => {
    if (!id || !answer.trim()) return;
    const currentQuestion = questions[currentQuestionIndex];
    if (!currentQuestion) return;

    try {
      const response = await interviewAPI.getFollowUp(
        parseInt(id),
        currentQuestionIndex + 1,
        answer
      );
      setFollowUpQuestions(prev => [...prev, response.data.data.follow_up_question]);
    } catch (error) {
      console.error('Failed to get follow-up question:', error);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!id) return;
    
    let finalAnswer = answer;
    const currentQuestion = questions[currentQuestionIndex];
    
    if (currentQuestion?.question_type === 'coding' && whiteboardData) {
      finalAnswer = `代码：\n${answer}\n\n设计图数据：${whiteboardData}`;
    } else if (currentQuestion?.question_type === 'choice') {
      finalAnswer = choiceAnswer;
    }

    if (!finalAnswer.trim()) return;
    
    setSubmitting(true);

    try {
      await interviewAPI.submitAnswer(
        parseInt(id),
        currentQuestionIndex + 1,
        finalAnswer
      );

      if (currentQuestionIndex >= questions.length - 1) {
        stopTimer();
        if (isVideoRecording) {
          await stopVideoRecording();
        }
        await interviewAPI.complete(parseInt(id));
        navigate(`/interviews/${id}/report`);
      } else {
        const questionsRes = await interviewAPI.getQuestions(parseInt(id));
        setQuestions(questionsRes.data.data);
        setCurrentQuestionIndex(prev => prev + 1);
        setAnswer('');
        setFollowUpQuestions([]);
        setChoiceAnswer('');
        startTimer();
      }
    } catch (error) {
      console.error('Failed to submit answer:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleRecording = () => {
    setIsRecording(!isRecording);
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    setLastPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    });
    setIsDrawing(true);
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    ctx.beginPath();
    ctx.moveTo(lastPos.x, lastPos.y);
    ctx.lineTo(x, y);
    ctx.strokeStyle = drawingTool === 'eraser' ? '#ffffff' : '#000000';
    ctx.lineWidth = drawingTool === 'eraser' ? 10 : 2;
    ctx.stroke();

    setLastPos({ x, y });
  };

  const handleCanvasMouseUp = () => {
    setIsDrawing(false);
    saveWhiteboard();
  };

  const saveWhiteboard = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      setWhiteboardData(canvas.toDataURL());
    }
  };

  const clearWhiteboard = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setWhiteboardData('');
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
    }
  }, [showWhiteboard]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  const currentQuestion = questions[currentQuestionIndex];

  if (!currentQuestion) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-gray-500">没有更多问题了</div>
      </div>
    );
  }

  const isCodingQuestion = currentQuestion.question_type === 'coding';
  const isDesignQuestion = currentQuestion.question_type === 'design';
  const isChoiceQuestion = currentQuestion.question_type === 'choice';
  const isPressureMode = interview?.mode === 'pressure';

  return (
    <div className="max-w-5xl mx-auto">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 min-h-[600px] flex flex-col">
        <div className="p-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-semibold text-gray-900">
                {interview?.target_position}
              </h1>
              <div className="flex items-center gap-4 mt-1">
                <p className="text-sm text-gray-500">
                  问题 {currentQuestionIndex + 1} / {questions.length}
                </p>
                {isPressureMode && (
                  <span className="px-2 py-1 bg-red-100 text-red-700 text-xs rounded-full">
                    压力面试模式
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-lg font-mono font-bold text-blue-600">
                ⏱ {formatTime(timer)}
              </div>
              <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 transition-all"
                  style={{ width: `${((currentQuestionIndex + 1) / questions.length) * 100}%` }}
                />
              </div>
              <span className="text-sm text-gray-600">
                {Math.round(((currentQuestionIndex + 1) / questions.length) * 100)}%
              </span>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="space-y-6">
            <div className="flex gap-4">
              <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold shrink-0">
                AI
              </div>
              <div className="flex-1">
                <div className="bg-blue-50 rounded-2xl rounded-tl-none p-4">
                  <p className="text-sm text-gray-500 mb-2">
                    <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs">
                      {currentQuestion.question_type}
                    </span>
                  </p>
                  <p className="text-gray-900 whitespace-pre-wrap">{currentQuestion.question_content}</p>
                </div>
              </div>
            </div>

            {followUpQuestions.map((followUp, index) => (
              <div key={index} className="flex gap-4 ml-8">
                <div className="w-8 h-8 rounded-full bg-orange-100 flex items-center justify-center text-orange-600 font-bold shrink-0 text-sm">
                  追问
                </div>
                <div className="flex-1">
                  <div className="bg-orange-50 rounded-2xl rounded-tl-none p-4">
                    <p className="text-gray-900">{followUp}</p>
                  </div>
                </div>
              </div>
            ))}

            {currentQuestion.user_answer && (
              <div className="flex gap-4 flex-row-reverse">
                <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center text-green-600 font-bold shrink-0">
                  你
                </div>
                <div className="flex-1">
                  <div className="bg-green-50 rounded-2xl rounded-tr-none p-4">
                    <p className="text-gray-900 whitespace-pre-wrap">{currentQuestion.user_answer}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div ref={messagesEndRef} />
        </div>

        {currentQuestion.status !== 'answered' && (
          <div className="p-4 border-t border-gray-200">
            {isDesignQuestion && (
              <div className="mb-4">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium text-gray-700">系统设计白板</label>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setDrawingTool('pen')}
                      className={`px-3 py-1 rounded text-sm ${drawingTool === 'pen' ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-700'}`}
                    >
                      画笔
                    </button>
                    <button
                      onClick={() => setDrawingTool('eraser')}
                      className={`px-3 py-1 rounded text-sm ${drawingTool === 'eraser' ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-700'}`}
                    >
                      橡皮
                    </button>
                    <button
                      onClick={clearWhiteboard}
                      className="px-3 py-1 rounded text-sm bg-gray-100 text-gray-700"
                    >
                      清空
                    </button>
                  </div>
                </div>
                <canvas
                  ref={canvasRef}
                  width={800}
                  height={400}
                  className="border border-gray-300 rounded-lg cursor-crosshair bg-white w-full"
                  onMouseDown={handleCanvasMouseDown}
                  onMouseMove={handleCanvasMouseMove}
                  onMouseUp={handleCanvasMouseUp}
                  onMouseLeave={handleCanvasMouseUp}
                />
              </div>
            )}

            {isChoiceQuestion && (
              <div className="mb-4">
                <label className="text-sm font-medium text-gray-700 mb-2 block">请选择答案</label>
                <div className="grid grid-cols-2 gap-2">
                  {['A', 'B', 'C', 'D'].map((option) => (
                    <button
                      key={option}
                      onClick={() => setChoiceAnswer(option)}
                      className={`p-4 rounded-lg border-2 text-left transition-colors ${
                        choiceAnswer === option
                          ? 'border-blue-500 bg-blue-50'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <span className="font-bold mr-2">{option}.</span>
                      <span className="text-gray-700">选项 {option}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isCodingQuestion ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <select
                    value={codeLanguage}
                    onChange={(e) => setCodeLanguage(e.target.value)}
                    className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  >
                    <option value="python">Python</option>
                    <option value="javascript">JavaScript</option>
                    <option value="java">Java</option>
                  </select>
                  <button
                    onClick={runCode}
                    disabled={runningCode}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 flex items-center gap-2"
                  >
                    {runningCode ? '运行中...' : '▶ 运行代码'}
                  </button>
                </div>
                <div className="border border-gray-300 rounded-lg overflow-hidden" style={{ height: '300px' }}>
                  <Editor
                    height="100%"
                    language={codeLanguage}
                    value={answer}
                    onChange={(value) => setAnswer(value || '')}
                    theme="vs-dark"
                    options={{
                      minimap: { enabled: false },
                      fontSize: 14,
                      lineNumbers: 'on'
                    }}
                  />
                </div>
                {(codeOutput || codeError) && (
                  <div className="bg-gray-900 text-gray-100 p-4 rounded-lg font-mono text-sm">
                    {codeOutput && (
                      <div>
                        <span className="text-green-400">输出:</span>
                        <pre className="whitespace-pre-wrap mt-1">{codeOutput}</pre>
                      </div>
                    )}
                    {codeError && (
                      <div className="mt-2">
                        <span className="text-red-400">错误:</span>
                        <pre className="whitespace-pre-wrap mt-1">{codeError}</pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : !isChoiceQuestion && (
              <div className="flex flex-col gap-3">
                <textarea
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="请输入你的回答..."
                  rows={4}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 resize-none"
                />
              </div>
            )}

            <div className="flex items-center justify-between mt-4">
              <div className="flex gap-2">
                <button
                  onClick={toggleRecording}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${isRecording ? 'bg-red-500 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                >
                  {isRecording ? (
                    <>
                      <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                      录音中...
                    </>
                  ) : (
                    <>
                      <span>🎤</span>
                      语音输入
                    </>
                  )}
                </button>
                <button
                  onClick={isVideoRecording ? stopVideoRecording : startVideoRecording}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors ${isVideoRecording ? 'bg-red-500 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                >
                  {isVideoRecording ? (
                    <>
                      <span className="w-2 h-2 bg-white rounded-full animate-pulse" />
                      录像中...
                    </>
                  ) : (
                    <>
                      <span>📹</span>
                      开始录像
                    </>
                  )}
                </button>
                {isPressureMode && (
                  <button
                    onClick={requestFollowUp}
                    className="flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-100 text-orange-700 hover:bg-orange-200 transition-colors"
                  >
                    <span>❓</span>
                    请求追问
                  </button>
                )}
              </div>
              <button
                onClick={handleSubmitAnswer}
                disabled={submitting || (!answer.trim() && !isChoiceQuestion) || (isChoiceQuestion && !choiceAnswer)}
                className="px-6 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {submitting ? '提交中...' : currentQuestionIndex >= questions.length - 1 ? '完成面试' : '提交回答'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default InterviewChat;
