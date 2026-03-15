"use client";
import React, { useState, useEffect, useRef } from 'react';

// --- Types & Interfaces ---
interface ChatMessage {
  role: 'system' | 'user' | 'ai';
  content: string;
}

interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
}

interface Quest {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  completed: boolean;
  topic: string;
  questions?: QuizQuestion[];
}

interface CourseData {
  id: string;
  name: string;
  chatLog: ChatMessage[];
  hasUploadedPdf: boolean;
}

// --- Demo Question Bank (Fallback safety net) ---
const QUESTION_BANK: Record<string, QuizQuestion[]> = {
  data_structures: [
    { question: "Which data structure uses LIFO (Last In, First Out)?", options: ["Queue", "Stack", "Linked List", "Tree"], correctIndex: 1 },
    { question: "What is the time complexity to access an element in an Array by index?", options: ["O(1)", "O(n)", "O(log n)", "O(n^2)"], correctIndex: 0 },
    { question: "Which of these is NOT a balanced tree?", options: ["AVL Tree", "Red-Black Tree", "B-Tree", "Binary Search Tree (Basic)"], correctIndex: 3 }
  ],
  software_arch: [
    { question: "Which pattern ensures only one instance of a class exists?", options: ["Factory", "Observer", "Singleton", "Decorator"], correctIndex: 2 },
    { question: "In MVC, what does the 'M' stand for?", options: ["Module", "Model", "Method", "Middleware"], correctIndex: 1 },
    { question: "Which architectural style uses HTTP methods like GET and POST?", options: ["SOAP", "GraphQL", "REST", "gRPC"], correctIndex: 2 }
  ]
};

// RPG Rank System
const RANKS = [
  { level: 1, name: "🌱 Novice", minXp: 0 },
  { level: 2, name: "📖 Apprentice", minXp: 100 },
  { level: 3, name: "🛠️ Builder", minXp: 250 },
  { level: 4, name: "⚙️ Engineer", minXp: 450 },
  { level: 5, name: "👑 Grandmaster", minXp: 1000 },
];

export default function TutorInterface() {
  // --- Global App State ---
  const [activeTab, setActiveTab] = useState<'chat' | 'quests'>('chat');
  const [totalXP, setTotalXP] = useState(80);
  const [animateXp, setAnimateXp] = useState(false);

  const currentRank = RANKS.slice().reverse().find(r => totalXP >= r.minXp) || RANKS[0];
  const nextRank = RANKS.find(r => r.level === currentRank.level + 1) || currentRank;
  const progressPercent = currentRank.level === 5 ? 100 : ((totalXP - currentRank.minXp) / (nextRank.minXp - currentRank.minXp)) * 100;

  // --- Multi-Course State ---
  const [courses, setCourses] = useState<CourseData[]>([
    { id: 'data_structures', name: '🌳 Data Structures', chatLog: [], hasUploadedPdf: false },
    { id: 'software_arch', name: '🏗️ Software Architecture', chatLog: [], hasUploadedPdf: false }
  ]);
  const [activeCourseId, setActiveCourseId] = useState<string>('data_structures');
  const currentCourse = courses.find(c => c.id === activeCourseId) || courses[0];
  const updateCurrentCourse = (updates: Partial<CourseData>) => {
    setCourses(prev => prev.map(c => c.id === activeCourseId ? { ...c, ...updates } : c));
  };

  // --- Accessibility & Focus State ---
  const [bionicEnabled, setBionicEnabled] = useState(false);
  const [highContrast, setHighContrast] = useState(false);
  const [dyslexicFontEnabled, setDyslexicFontEnabled] = useState(false);
  const [globalFocusMode, setGlobalFocusMode] = useState(false);
  const [focusedMessage, setFocusedMessage] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // --- Chat Input State ---
  const [inputMode, setInputMode] = useState<'ask' | 'evaluate'>('ask');
  const [inputText, setInputText] = useState('');
  const [isInitializing, setIsInitializing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // --- Dynamic Quest State ---
  const [popupQuest, setPopupQuest] = useState<Quest | null>(null);
  const [quests, setQuests] = useState<Quest[]>([]);
  
  // Quiz Engine Variables
  const [activeQuiz, setActiveQuiz] = useState<Quest | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [quizTimer, setQuizTimer] = useState(15);
  const [quizFinished, setQuizFinished] = useState(false);

  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [currentCourse.chatLog]);

  // --- Quiz Timer Logic ---
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (activeQuiz && !quizFinished && selectedAnswer === null && quizTimer > 0) {
      interval = setInterval(() => setQuizTimer(prev => prev - 1), 1000);
    } else if (quizTimer === 0 && selectedAnswer === null) {
      handleAnswerSelect(-1); 
    }
    return () => clearInterval(interval);
  }, [activeQuiz, quizTimer, selectedAnswer, quizFinished]);

  const awardXP = (amount: number) => {
    setTotalXP(prev => prev + amount);
    setAnimateXp(true);
    setTimeout(() => setAnimateXp(false), 800);
  };

  // --- Start Quiz Engine ---
  const startQuiz = (quest: Quest) => {
    // Dynamically handle however many questions Phi-3 generated (or fallback to bank)
    const questions = (quest.questions && quest.questions.length > 0) 
      ? quest.questions 
      : (QUESTION_BANK[quest.topic] || QUESTION_BANK['data_structures']);
    
    setQuizQuestions(questions.slice(0, 3)); 
    setCurrentQIndex(0);
    setQuizScore(0);
    setSelectedAnswer(null);
    setQuizTimer(15);
    setQuizFinished(false);
    setActiveQuiz(quest);
  };

  const handleAnswerSelect = (index: number) => {
    if (selectedAnswer !== null) return; 
    setSelectedAnswer(index);
    if (index === quizQuestions[currentQIndex].correctIndex) setQuizScore(prev => prev + 1);

    setTimeout(() => {
      if (currentQIndex < quizQuestions.length - 1) {
        setCurrentQIndex(prev => prev + 1);
        setSelectedAnswer(null);
        setQuizTimer(15); 
      } else {
        setQuizFinished(true); 
      }
    }, 1500);
  };

  const finalizeQuiz = () => {
    const earnedXP = Math.floor(activeQuiz!.xpReward * (quizScore / quizQuestions.length));
    if (earnedXP > 0) awardXP(earnedXP);
    setQuests(quests.map(q => q.id === activeQuiz!.id ? { ...q, completed: true } : q));
    setActiveQuiz(null); 
  };

  // --- Add Course ---
  const handleAddCourse = () => {
    const courseName = prompt("Enter new course name:");
    if (courseName && courseName.trim()) {
      const newId = courseName.toLowerCase().replace(/\s+/g, '_') + '_' + Date.now();
      setCourses(prev => [...prev, { id: newId, name: courseName.trim(), chatLog: [], hasUploadedPdf: false }]);
      setActiveCourseId(newId);
    }
  };

  // --- Backend Interaction ---
  const loadCourseData = async () => {
    if (!selectedFile) return alert("Select a PDF first!");
    setIsInitializing(true);
    const formData = new FormData();
    formData.append("file", selectedFile);
    try {
      const res = await fetch('http://127.0.0.1:8000/upload-course', { method: 'POST', body: formData });
      const data = await res.json();
      updateCurrentCourse({ hasUploadedPdf: true, chatLog: [...currentCourse.chatLog, { role: 'system', content: data.message || `Vault Synced!` }] });
      awardXP(20); 
    } catch (error) { updateCurrentCourse({ chatLog: [...currentCourse.chatLog, { role: 'system', content: "Error syncing." }] }); }
    setIsInitializing(false);
    setSelectedFile(null);
  };

  const handleSubmit = async () => {
    if (!inputText.trim()) return;
    if (!currentCourse.hasUploadedPdf) return alert(`⚠️ Please upload a Course PDF for ${currentCourse.name} first.`);

    const currentInput = inputText;
    setInputText('');
    setIsLoading(true);

    if (inputMode === 'ask') {
      const newLog: ChatMessage[] = [...currentCourse.chatLog, { role: 'user', content: currentInput }];
      updateCurrentCourse({ chatLog: newLog });
      try {
        const res = await fetch('http://127.0.0.1:8000/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: currentInput }) });
        const data = await res.json();
        updateCurrentCourse({ chatLog: [...newLog, { role: 'ai', content: data.answer }] });
        awardXP(10); 
      } catch (error) { updateCurrentCourse({ chatLog: [...newLog, { role: 'ai', content: "Server error." }] }); }
    } else {
      const newLog: ChatMessage[] = [...currentCourse.chatLog, { role: 'user', content: `[Submitted Work]:\n${currentInput}` }];
      updateCurrentCourse({ chatLog: newLog });
      try {
        const res = await fetch('http://127.0.0.1:8000/evaluate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic: currentCourse.name, student_answer: currentInput }) });
        const data = await res.json(); 
        updateCurrentCourse({ chatLog: [...newLog, { role: 'ai', content: `Evaluation: ${data.knowledge_gap && data.knowledge_gap !== 'None' && String(data.knowledge_gap).toLowerCase() !== 'null' ? data.knowledge_gap : '🌟 Logic is sound! Great job.'}` }] });
        
        if (data.knowledge_gap && data.knowledge_gap.toLowerCase() !== 'none' && data.quest_title) {
           const newQuest: Quest = { 
              id: `q_${Date.now()}`, 
              title: data.quest_title, 
              description: data.description, 
              xpReward: data.points || 50, 
              completed: false, 
              topic: activeCourseId,
              questions: data.quiz 
           };
           setQuests(prev => [newQuest, ...prev]);
           setPopupQuest(newQuest); 
        } else { awardXP(50); }
      } catch (error) { updateCurrentCourse({ chatLog: [...newLog, { role: 'ai', content: "Failed to evaluate." }] }); }
    }
    setIsLoading(false);
  };

  // --- Bionic Reading & TTS ---
  const renderText = (text: string) => {
    if (!bionicEnabled) return text;
    return text.split(' ').map((word, i) => {
      const mid = Math.ceil(word.length / 2);
      return <span key={i}><b>{word.slice(0, mid)}</b>{word.slice(mid)}{' '}</span>;
    });
  };

  const handleSpeak = (text: string) => {
    if ('speechSynthesis' in window) {
      if (isSpeaking) { window.speechSynthesis.cancel(); setIsSpeaking(false); } 
      else {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.onend = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
        setIsSpeaking(true);
      }
    }
  };

  const closeFocusMode = () => {
    setFocusedMessage(null);
    if ('speechSynthesis' in window) { window.speechSynthesis.cancel(); setIsSpeaking(false); }
  };

  const theme = {
    bg: highContrast ? '#000' : '#f8fafc',
    text: highContrast ? '#fff' : '#1e293b',
    sidebar: highContrast ? '#111' : '#ffffff',
    primary: highContrast ? '#ffea00' : '#3b82f6',
    border: highContrast ? '#333' : '#e2e8f0',
    font: dyslexicFontEnabled ? "'OpenDyslexic', sans-serif" : 'system-ui, sans-serif'
  };
  const gridColors = ['#e21b3c', '#1368ce', '#d89e00', '#26890c'];

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', backgroundColor: theme.bg, color: theme.text, fontFamily: theme.font }}>
      <style>
        {`@import url('https://fonts.cdnfonts.com/css/opendyslexic');
          @keyframes xp-pop { 0% { transform: scale(1); } 50% { transform: scale(1.3); color: #10b981; } 100% { transform: scale(1); } }
          .xp-animate { animation: xp-pop 0.6s ease-out; display: inline-block; }
          .kahoot-btn:hover { filter: brightness(1.1); transform: scale(1.02); }
        `}
      </style>

      {/* --- GLOBAL FOCUS OVERLAY --- */}
      {globalFocusMode && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.85)', zIndex: 5, pointerEvents: 'none' }}></div>
      )}

      {/* --- KAHOOT QUIZ MODAL --- */}
      {activeQuiz && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: '#f1f5f9', display: 'flex', flexDirection: 'column', zIndex: 3000 }}>
          
          <div style={{ padding: '20px 40px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', boxShadow: '0 4px 6px rgba(0,0,0,0.05)' }}>
             <h2 style={{ margin: 0, color: '#333' }}>Quest: {activeQuiz.title}</h2>
             <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
               {!quizFinished && (
                 <div style={{ background: quizTimer <= 5 ? '#e21b3c' : '#8b5cf6', color: '#fff', padding: '10px 20px', borderRadius: '30px', fontWeight: 'bold', fontSize: '20px', transition: 'background 0.3s' }}>
                   ⏱️ {quizTimer}s
                 </div>
               )}
               <button onClick={() => setActiveQuiz(null)} style={{ background: 'transparent', color: '#94a3b8', border: 'none', fontSize: '16px', fontWeight: 'bold', cursor: 'pointer' }}>
                 ✕ Quit Quiz
               </button>
             </div>
          </div>

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '40px', maxWidth: '1000px', margin: '0 auto', width: '100%', justifyContent: 'center' }}>
            {!quizFinished ? (
               <>
                 <div style={{ textAlign: 'center', marginBottom: '40px' }}>
                    <span style={{ color: '#64748b', fontWeight: 'bold', letterSpacing: '2px' }}>QUESTION {currentQIndex + 1} OF {quizQuestions.length}</span>
                    <h1 style={{ fontSize: '36px', color: '#0f172a', margin: '15px 0' }}>{quizQuestions[currentQIndex]?.question}</h1>
                 </div>
                 <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', height: '300px' }}>
                    {quizQuestions[currentQIndex]?.options.map((option, idx) => {
                       let bg = gridColors[idx];
                       if (selectedAnswer !== null) {
                         if (idx === quizQuestions[currentQIndex].correctIndex) bg = '#26890c'; 
                         else if (idx === selectedAnswer) bg = '#e21b3c'; 
                         else bg = '#cbd5e1'; 
                       }
                       return (
                         <button key={idx} onClick={() => handleAnswerSelect(idx)} className="kahoot-btn" style={{ backgroundColor: bg, color: '#fff', border: 'none', borderRadius: '15px', fontSize: '24px', fontWeight: 'bold', cursor: selectedAnswer === null ? 'pointer' : 'default', transition: 'all 0.2s', boxShadow: '0 8px 0 rgba(0,0,0,0.2)' }}>
                           {option}
                         </button>
                       )
                    })}
                 </div>
               </>
            ) : (
               <div style={{ textAlign: 'center', backgroundColor: '#fff', padding: '50px', borderRadius: '20px', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)' }}>
                  <h1 style={{ fontSize: '48px', margin: '0 0 20px 0' }}>{quizScore === quizQuestions.length ? '🏆 Flawless!' : '👏 Great Effort!'}</h1>
                  <h2 style={{ color: '#64748b' }}>You scored {quizScore} out of {quizQuestions.length}</h2>
                  <div style={{ margin: '30px 0', fontSize: '24px', fontWeight: 'bold', color: '#10b981' }}>+{Math.floor(activeQuiz.xpReward * (quizScore / quizQuestions.length))} XP Earned</div>
                  <button onClick={finalizeQuiz} style={{ padding: '15px 40px', fontSize: '20px', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: '10px', cursor: 'pointer', fontWeight: 'bold', boxShadow: '0 4px 0 #2563eb' }}>Claim Rewards & Return</button>
               </div>
            )}
          </div>
        </div>
      )}

      {/* --- SIDEBAR --- */}
      <div style={{ width: '280px', backgroundColor: theme.sidebar, borderRight: `1px solid ${theme.border}`, padding: '20px', display: 'flex', flexDirection: 'column', flexShrink: 0, zIndex: 10 }}>
        <h2 style={{ color: theme.primary, marginBottom: '30px', fontWeight: 'bold' }}>👨‍💻 Aegis</h2>
        
        <div style={{ background: highContrast ? '#222' : '#f1f5f9', padding: '15px', borderRadius: '10px', marginBottom: '30px', border: `1px solid ${theme.border}` }}>
          <div style={{ display: 'flex', flexDirection: 'column', marginBottom: '10px' }}>
            <span style={{ fontSize: '14px', color: '#64748b' }}>Current Rank</span>
            <strong style={{ fontSize: '18px' }}>{currentRank.name}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px', fontSize: '14px' }}>
            <span>Lvl {currentRank.level}</span>
            <strong className={animateXp ? 'xp-animate' : ''} style={{ color: theme.primary }}>{totalXP} XP</strong>
          </div>
          <div style={{ width: '100%', backgroundColor: '#cbd5e1', borderRadius: '5px', height: '8px', overflow: 'hidden' }}>
            <div style={{ width: `${progressPercent}%`, backgroundColor: theme.primary, height: '100%', transition: 'width 0.5s' }}></div>
          </div>
        </div>

        <h4 style={{ textTransform: 'uppercase', fontSize: '12px', color: '#64748b', marginBottom: '10px' }}>Your Courses</h4>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, overflowY: 'auto' }}>
          {courses.map(course => (
            <button key={course.id} onClick={() => setActiveCourseId(course.id)} style={{ textAlign: 'left', padding: '10px', borderRadius: '8px', border: 'none', background: activeCourseId === course.id ? theme.primary : 'transparent', color: activeCourseId === course.id ? (highContrast ? '#000' : '#fff') : theme.text, cursor: 'pointer', fontWeight: activeCourseId === course.id ? 'bold' : 'normal' }}>
              {course.name}
            </button>
          ))}
          <button onClick={handleAddCourse} style={{ padding: '10px', borderRadius: '8px', border: `1px dashed ${theme.primary}`, background: 'transparent', color: theme.primary, cursor: 'pointer', fontWeight: 'bold' }}>➕ Add Course</button>
        </div>
      </div>

      {/* --- MAIN CONTENT --- */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '20px 40px', overflow: 'hidden', zIndex: 10 }}>
        
        {/* Top Navbar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', paddingBottom: '20px', borderBottom: `1px solid ${theme.border}` }}>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button onClick={() => setActiveTab('chat')} style={{ padding: '8px 16px', borderRadius: '20px', border: 'none', background: activeTab === 'chat' ? theme.primary : (highContrast ? '#222' : '#e2e8f0'), color: activeTab === 'chat' ? (highContrast ? '#000' : '#fff') : theme.text, cursor: 'pointer', fontWeight: 'bold' }}>💬 Tutor Chat</button>
            <button onClick={() => setActiveTab('quests')} style={{ padding: '8px 16px', borderRadius: '20px', border: 'none', background: activeTab === 'quests' ? '#8b5cf6' : (highContrast ? '#222' : '#e2e8f0'), color: activeTab === 'quests' ? '#fff' : theme.text, cursor: 'pointer', fontWeight: 'bold' }}>🎯 Active Quests {quests.filter(q => !q.completed).length > 0 && `(${quests.filter(q => !q.completed).length})`}</button>
          </div>
          
          <div style={{ display: 'flex', gap: '10px' }}>
            <button onClick={() => setGlobalFocusMode(!globalFocusMode)} style={{ padding: '8px 12px', borderRadius: '5px', border: `1px solid ${theme.primary}`, background: globalFocusMode ? theme.primary : 'transparent', color: globalFocusMode ? (highContrast ? '#000' : '#fff') : theme.primary, cursor: 'pointer', fontSize: '14px', fontWeight: 'bold' }}>💡 Focus Mode</button>
            <button onClick={() => setDyslexicFontEnabled(!dyslexicFontEnabled)} style={{ padding: '8px 12px', borderRadius: '5px', border: `1px solid ${theme.primary}`, background: dyslexicFontEnabled ? theme.primary : 'transparent', color: dyslexicFontEnabled ? (highContrast ? '#000' : '#fff') : theme.primary, cursor: 'pointer', fontSize: '14px' }}>🅰️ Dyslexia Font</button>
            <button onClick={() => setBionicEnabled(!bionicEnabled)} style={{ padding: '8px 12px', borderRadius: '5px', border: `1px solid ${theme.primary}`, background: bionicEnabled ? theme.primary : 'transparent', color: bionicEnabled ? (highContrast ? '#000' : '#fff') : theme.primary, cursor: 'pointer', fontSize: '14px' }}>📖 Bionic Reading</button>
            <button onClick={() => setHighContrast(!highContrast)} style={{ padding: '8px 12px', borderRadius: '5px', border: `1px solid ${theme.primary}`, background: highContrast ? theme.primary : 'transparent', color: highContrast ? '#000' : theme.primary, cursor: 'pointer', fontSize: '14px' }}>🌗 High Contrast</button>
          </div>
        </div>

        {/* --- CHAT TAB --- */}
        {activeTab === 'chat' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', maxWidth: '800px', margin: '0 auto', width: '100%', minHeight: 0 }}>
            <h2 style={{marginTop: 0, marginBottom: '15px'}}>{currentCourse.name} Workspace</h2>
            <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', background: highContrast ? '#222' : '#f1f5f9', padding: '15px', borderRadius: '10px', alignItems: 'center' }}>
              <span style={{ fontSize: '14px', fontWeight: 'bold' }}>Upload PDF Context:</span>
              <input type="file" accept="application/pdf" onChange={(e) => setSelectedFile(e.target.files ? e.target.files[0] : null)} style={{ flex: 1 }} />
              <button onClick={loadCourseData} disabled={isInitializing || !selectedFile} style={{ padding: '8px 15px', background: '#10b981', color: 'white', border: 'none', borderRadius: '8px', cursor: (isInitializing || !selectedFile) ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}>{isInitializing ? "Syncing..." : "Upload to Vault"}</button>
            </div>
            
            <div style={{ flex: 1, border: `1px solid ${theme.border}`, borderRadius: '10px', backgroundColor: highContrast ? '#111' : '#fff', padding: '20px', overflowY: 'auto', marginBottom: '20px', boxShadow: '0 4px 6px rgba(0,0,0,0.05)' }}>
              {currentCourse.chatLog.length === 0 && <p style={{ textAlign: 'center', color: '#94a3b8', marginTop: '100px' }}>Upload a slide deck and ask a question, or submit work for evaluation.</p>}
              {currentCourse.chatLog.map((msg, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: msg.role === 'user' ? 'flex-end' : 'flex-start', marginBottom: '15px' }}>
                  <div onClick={() => msg.role === 'ai' && setFocusedMessage(msg.content)} style={{ background: msg.role === 'user' ? theme.primary : (highContrast ? '#333' : '#f1f5f9'), color: msg.role === 'user' ? (highContrast ? '#000' : '#fff') : theme.text, padding: '12px 18px', borderRadius: '15px', maxWidth: '85%', lineHeight: '1.5', whiteSpace: 'pre-wrap', cursor: msg.role === 'ai' ? 'zoom-in' : 'default' }}>
                    {renderText(msg.content)}
                  </div>
                </div>
              ))}
              {isLoading && <div style={{ color: '#64748b', fontStyle: 'italic', marginBottom: '10px' }}>Tutor is analyzing...</div>}
              <div ref={chatEndRef} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', background: highContrast ? '#111' : '#f8fafc', padding: '15px', borderRadius: '10px', border: `1px solid ${theme.border}`, flexShrink: 0 }}>
               <div style={{ display: 'flex', gap: '15px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}><input type="radio" checked={inputMode === 'ask'} onChange={() => setInputMode('ask')} />💬 Ask a Question</label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '5px', cursor: 'pointer' }}><input type="radio" checked={inputMode === 'evaluate'} onChange={() => setInputMode('evaluate')} />📝 Evaluate My Work</label>
               </div>
               <div style={{ display: 'flex', gap: '10px' }}>
                 {inputMode === 'ask' ? (
                    <input type="text" value={inputText} onChange={(e) => setInputText(e.target.value)} onKeyPress={(e) => e.key === 'Enter' && handleSubmit()} placeholder={`Ask about ${currentCourse.name}...`} style={{ flex: 1, padding: '15px', borderRadius: '8px', border: `1px solid ${theme.border}`, backgroundColor: highContrast ? '#222' : '#fff', color: theme.text, fontSize: '16px' }} />
                 ) : (
                    <textarea value={inputText} onChange={(e) => setInputText(e.target.value)} placeholder="Explain a concept in your own words, or paste an exercise and your solution for me to check..." rows={3} style={{ flex: 1, padding: '15px', borderRadius: '8px', border: `1px solid ${theme.border}`, backgroundColor: highContrast ? '#222' : '#fff', color: theme.text, fontSize: '14px', fontFamily: 'monospace' }} />
                 )}
                 <button onClick={handleSubmit} style={{ padding: '0 25px', background: inputMode === 'ask' ? theme.primary : '#8b5cf6', color: highContrast ? '#000' : '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', fontSize: '16px' }}>{inputMode === 'ask' ? 'Send' : 'Evaluate'}</button>
               </div>
            </div>
          </div>
        )}

        {/* --- QUESTS TAB --- */}
        {activeTab === 'quests' && (
          <div style={{ maxWidth: '800px', margin: '0 auto', width: '100%', overflowY: 'auto' }}>
            <h3 style={{ marginBottom: '20px' }}>Adaptive Learning Quests</h3>
            <p style={{ color: '#64748b', marginBottom: '30px' }}>Complete these mini-quizzes to fix your knowledge gaps and earn massive XP.</p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              {quests.length === 0 && <p style={{ color: '#94a3b8', fontStyle: 'italic' }}>No active quests. Submit exercises in the Chat tab to generate challenges!</p>}
              {quests.map(quest => (
                <div key={quest.id} style={{ border: `1px solid ${theme.border}`, backgroundColor: highContrast ? '#111' : '#fff', padding: '20px', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', opacity: quest.completed ? 0.6 : 1 }}>
                  <div>
                    {/* NEW: XP Badge next to Quest Title! */}
                    <h4 style={{ margin: '0 0 5px 0', color: quest.completed ? '#10b981' : theme.text, display: 'flex', alignItems: 'center', gap: '10px' }}>
                      {quest.completed ? '✅ ' : '🔥 '} {quest.title} 
                      {!quest.completed && <span style={{fontSize: '14px', padding: '4px 8px', background: '#fef3c7', color: '#d97706', borderRadius: '20px'}}>🪙 {quest.xpReward} XP</span>}
                    </h4>
                    <p style={{ margin: 0, color: '#64748b', fontSize: '14px' }}>{renderText(quest.description)}</p>
                  </div>
                  {!quest.completed ? (
                    <button onClick={() => startQuiz(quest)} style={{ background: '#8b5cf6', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', boxShadow: '0 4px 0 #7c3aed' }}>
                      Start Quiz
                    </button>
                  ) : (
                    <span style={{ color: '#10b981', fontWeight: 'bold' }}>Completed</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
      
      {/* KNOWLEDGE GAP POPUP MODAL */}
      {popupQuest && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.6)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000 }}>
          <div style={{ backgroundColor: theme.bg, padding: '30px', borderRadius: '15px', maxWidth: '500px', width: '90%', border: `2px solid ${theme.primary}`, boxShadow: '0 10px 25px rgba(0,0,0,0.2)', zIndex: 1001 }}>
            <h2 style={{ margin: '0 0 15px 0', color: '#f59e0b' }}>⚠️ Knowledge Gap Detected!</h2>
            <p style={{ marginBottom: '10px' }}>I noticed a flaw in your logic regarding <strong>{popupQuest.title}</strong>.</p>
            <p style={{ marginBottom: '20px', color: '#64748b' }}><em>" {popupQuest.description} "</em></p>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: highContrast ? '#222' : '#f1f5f9', padding: '10px', borderRadius: '8px', marginBottom: '25px' }}>
               <span>Potential Reward:</span>
               <span style={{ fontWeight: 'bold', color: theme.primary }}>Up to +{popupQuest.xpReward} XP</span>
            </div>
            <div style={{ display: 'flex', gap: '15px' }}>
              <button onClick={() => { setPopupQuest(null); setActiveTab('quests'); }} style={{ flex: 1, padding: '12px', background: theme.primary, color: highContrast ? '#000' : '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>
                Go to Quests Tab
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CLICK-TO-FOCUS (VIGNETTE) MODAL */}
      {focusedMessage && (
        <div onClick={closeFocusMode} style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'radial-gradient(circle, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0.98) 100%)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 2000, cursor: 'zoom-out', padding: '20px' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ backgroundColor: theme.bg, padding: '40px', borderRadius: '15px', maxWidth: '800px', width: '100%', maxHeight: '80vh', overflowY: 'auto', zIndex: 2001, cursor: 'default' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `1px solid ${theme.border}`, paddingBottom: '15px', marginBottom: '20px' }}>
               <h3 style={{ margin: 0, color: theme.primary }}>🔍 Focus Mode</h3>
               <div style={{ display: 'flex', gap: '10px' }}>
                 <button onClick={() => handleSpeak(focusedMessage)} style={{ padding: '8px 16px', borderRadius: '20px', border: `1px solid ${theme.primary}`, background: isSpeaking ? theme.primary : 'transparent', color: isSpeaking ? (highContrast ? '#000' : '#fff') : theme.primary, cursor: 'pointer', fontWeight: 'bold' }}>
                   {isSpeaking ? '⏹️ Stop Reading' : '🔊 Read Aloud'}
                 </button>
                 <button onClick={closeFocusMode} style={{ padding: '8px 16px', borderRadius: '20px', border: 'none', background: '#ef4444', color: '#fff', cursor: 'pointer', fontWeight: 'bold' }}>✕ Close</button>
               </div>
            </div>
            <div style={{ fontSize: '20px', lineHeight: '1.8', whiteSpace: 'pre-wrap' }}>{renderText(focusedMessage)}</div>
          </div>
        </div>
      )}
    </div>
  );
}