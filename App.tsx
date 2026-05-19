import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Map, Navigation, Locate, Loader2, Play, Compass, Eye, Box, Layers, X, Info, Moon, Sun, Menu, ChevronLeft, Send, ChevronDown, Search, Edit2, Check, Minus, Maximize2, RotateCcw, Save, FolderOpen, DoorOpen, AppWindow, Armchair, LayoutTemplate, Trash2, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Plus } from 'lucide-react';
import MapVisualizer from './components/MapVisualizer';
import { generateMapFromText } from './services/geminiService';
import { findPath, generateInstructions } from './utils/pathfinder';
import { MapData, Point, Room, Feature, FeatureType } from './types';
import { THEMES } from './constants';
import { playSound } from './utils/audio';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const App: React.FC = () => {
  // UI State
  const [darkMode, setDarkMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  
  // Data State
  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', text: "Hello! Describe a building, and I'll generate a multi-floor 3D map for you." }
  ]);
  const [loading, setLoading] = useState(false);
  const [mapData, setMapData] = useState<MapData | null>(null);
  const [isFirstPerson, setIsFirstPerson] = useState(false);
  const [resetCameraTrigger, setResetCameraTrigger] = useState(0); // Simple counter to trigger resets
  
  // Navigation State
  const [startRoom, setStartRoom] = useState<Room | null>(null);
  const [endRoom, setEndRoom] = useState<Room | null>(null);
  const [path, setPath] = useState<Point[]>([]);
  const [instructions, setInstructions] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  // New Features & Selection
  const [currentFloor, setCurrentFloor] = useState(1);
  const [selectedRoomDetails, setSelectedRoomDetails] = useState<Room | null>(null);
  const [isRoomCardMinimized, setIsRoomCardMinimized] = useState(false);
  const [isEditingRoom, setIsEditingRoom] = useState(false);
  
  // Edit Form State
  const [editForm, setEditForm] = useState<{
    name: string;
    description: string;
    color: string;
    features: Feature[];
  }>({ name: '', description: '', color: '#000000', features: [] });
  
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Sync dark mode with body class
  useEffect(() => {
    if (darkMode) {
      document.body.classList.add('dark');
    } else {
      document.body.classList.remove('dark');
    }
  }, [darkMode]);

  useEffect(() => {
    if (chatScrollRef.current) {
        chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Determine if current prompt matches a theme
  const currentThemeId = useMemo(() => {
    return THEMES.find(t => t.prompt === prompt)?.id || "";
  }, [prompt]);

  // Search Results
  const searchResults = useMemo(() => {
      if (!mapData || !searchQuery) return [];
      return mapData.rooms.filter(r => r.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [mapData, searchQuery]);

  // Real-time Preview Data: Overlays editForm data onto the map
  const previewMapData = useMemo(() => {
    if (!mapData) return null;
    if (!isEditingRoom || !selectedRoomDetails) return mapData;
    
    return {
        ...mapData,
        rooms: mapData.rooms.map(r => {
            if (r.id === selectedRoomDetails.id) {
                return {
                    ...r,
                    name: editForm.name,
                    description: editForm.description,
                    color: editForm.color,
                    features: editForm.features
                };
            }
            return r;
        })
    };
  }, [mapData, isEditingRoom, selectedRoomDetails, editForm]);

  const handleSendMessage = async () => {
    if (!prompt.trim()) return;
    
    playSound('click');

    const userMsg = prompt;
    setMessages(prev => [...prev, { role: 'user', text: userMsg }]);
    setPrompt("");
    setLoading(true);
    setError(null);
    
    // We do NOT reset mapData here to allow updates.
    setStartRoom(null);
    setEndRoom(null);
    setPath([]);
    setInstructions([]);
    setSelectedRoomDetails(null);
    setIsRoomCardMinimized(false);

    try {
      const data = await generateMapFromText(userMsg, mapData || undefined);
      setMapData(data);
      
      const roomCount = data.rooms.length;
      const floorCount = new Set(data.rooms.map(r => r.floor)).size;
      
      playSound('success');
      setMessages(prev => [...prev, { role: 'assistant', text: `Map updated! Now showing ${roomCount} rooms across ${floorCount} floor(s).` }]);
    } catch (err: any) {
      const errMsg = err.message || "Failed to generate map.";
      setError(errMsg);
      playSound('error');
      setMessages(prev => [...prev, { role: 'assistant', text: `Error: ${errMsg}` }]);
    } finally {
      setLoading(false);
    }
  };

  const calculatePath = () => {
    if (!mapData || !startRoom || !endRoom) return;

    const calculatedPath = findPath(startRoom, endRoom, mapData);
    
    if (calculatedPath.length === 0) {
      setError("Could not find a valid path between these rooms (even using stairs).");
      playSound('error');
    } else {
      setError(null);
      setPath(calculatedPath);
      const inst = generateInstructions(calculatedPath, mapData.rooms);
      setInstructions(inst);
      playSound('success');
    }
  };

  const handleRoomClick = (room: Room) => {
    playSound('select');
    setSelectedRoomDetails(room);
    setIsRoomCardMinimized(false);
    setIsEditingRoom(false);
    setEditForm({ 
        name: room.name, 
        description: room.description || '', 
        color: room.color || '#cccccc',
        features: room.features ? [...room.features] : []
    });
  };

  const handleSearchResultClick = (room: Room) => {
      playSound('click');
      setCurrentFloor(room.floor || 1);
      handleRoomClick(room);
  };

  const handleSetStart = () => {
    if (selectedRoomDetails) {
        playSound('click');
        setStartRoom(selectedRoomDetails);
        setSelectedRoomDetails(null); 
    }
  };

  const handleSetEnd = () => {
    if (selectedRoomDetails) {
        playSound('click');
        setEndRoom(selectedRoomDetails);
        setSelectedRoomDetails(null); 
    }
  };

  const saveRoomChanges = () => {
    if (!selectedRoomDetails || !mapData) return;
    playSound('success');

    const updatedRooms = mapData.rooms.map(r => {
        if (r.id === selectedRoomDetails.id) {
            return {
                ...r,
                name: editForm.name,
                description: editForm.description,
                color: editForm.color,
                features: editForm.features
            };
        }
        return r;
    });

    setMapData({ ...mapData, rooms: updatedRooms });
    
    // Update local selection so changes reflect immediately in UI
    setSelectedRoomDetails(prev => prev ? ({ 
        ...prev, 
        name: editForm.name, 
        description: editForm.description, 
        color: editForm.color,
        features: editForm.features
    }) : null);
    setIsEditingRoom(false);
  };

  // --- FEATURE EDITING LOGIC ---

  const addFeature = (type: FeatureType) => {
    if (!selectedRoomDetails) return;
    playSound('click');
    const roomW = selectedRoomDetails.width;
    const roomH = selectedRoomDetails.height;
    
    let newFeature: Feature = {
        type,
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        rotation: 0,
        color: undefined
    };

    if (type === 'table') {
        newFeature.width = 1.2;
        newFeature.height = 0.8;
    } else if (type === 'chair') {
        newFeature.width = 0.5;
        newFeature.height = 0.5;
        newFeature.x = 0.8; // Offset slightly so it doesn't spawn inside a table if present
    } else if (type === 'door') {
        newFeature.width = 1.0;
        newFeature.height = 0.2;
        // Default to North Wall
        newFeature.y = -(roomH / 2);
        newFeature.rotation = 0;
    } else if (type === 'window') {
        newFeature.width = 1.2;
        newFeature.height = 0.2;
        // Default to South Wall
        newFeature.y = (roomH / 2);
        newFeature.rotation = 0;
    }

    setEditForm(prev => ({
        ...prev,
        features: [...prev.features, newFeature]
    }));
  };

  const updateFeature = (index: number, updates: Partial<Feature>) => {
      // No sound here to avoid spamming while dragging sliders
      setEditForm(prev => {
          const newFeatures = [...prev.features];
          newFeatures[index] = { ...newFeatures[index], ...updates };
          return { ...prev, features: newFeatures };
      });
  };

  const snapFeatureToWall = (index: number, wall: 'N' | 'S' | 'E' | 'W') => {
      if (!selectedRoomDetails) return;
      playSound('click');
      const roomW = selectedRoomDetails.width;
      const roomH = selectedRoomDetails.height;
      const feature = editForm.features[index];
      
      let updates: Partial<Feature> = {};
      
      // Assume thickness for wall objects is usually along Height if horizontal, or Width if vertical
      // For simplicity, we just set center positions.
      
      switch(wall) {
          case 'N': 
            updates = { x: 0, y: -(roomH / 2), rotation: 0, width: feature.width > feature.height ? feature.width : feature.height, height: feature.width > feature.height ? feature.height : feature.width };
            break;
          case 'S':
            updates = { x: 0, y: (roomH / 2), rotation: 0, width: feature.width > feature.height ? feature.width : feature.height, height: feature.width > feature.height ? feature.height : feature.width };
            break;
          case 'W':
            // Rotate 90 deg
            updates = { x: -(roomW / 2), y: 0, rotation: 90, width: feature.width < feature.height ? feature.width : feature.height, height: feature.width < feature.height ? feature.height : feature.width };
            break;
          case 'E':
            updates = { x: (roomW / 2), y: 0, rotation: 90, width: feature.width < feature.height ? feature.width : feature.height, height: feature.width < feature.height ? feature.height : feature.width };
            break;
      }
      updateFeature(index, updates);
  };

  const removeFeature = (index: number) => {
      playSound('error'); 
      setEditForm(prev => ({
          ...prev,
          features: prev.features.filter((_, i) => i !== index)
      }));
  };

  // -----------------------------

  const handleExpandRoomCard = () => {
      playSound('ui');
      setIsRoomCardMinimized(false);
  };

  const handleSaveMap = () => {
    playSound('click');
    if (!mapData) {
        setMessages(prev => [...prev, { role: 'assistant', text: "No map to save yet. Generate one first!" }]);
        return;
    }
    try {
        localStorage.setItem('navigen_map_data', JSON.stringify(mapData));
        localStorage.setItem('navigen_messages', JSON.stringify(messages));
        playSound('success');
        setMessages(prev => [...prev, { role: 'assistant', text: "Map layout and chat history saved to browser storage." }]);
    } catch (e) {
        playSound('error');
        setMessages(prev => [...prev, { role: 'assistant', text: "Failed to save map to local storage." }]);
    }
  };

  const handleLoadMap = () => {
    playSound('click');
    try {
        const savedMap = localStorage.getItem('navigen_map_data');
        const savedMessages = localStorage.getItem('navigen_messages');
        
        if (savedMap) {
            setMapData(JSON.parse(savedMap));
            if (savedMessages) {
                setMessages(JSON.parse(savedMessages));
            } else {
                 setMessages(prev => [...prev, { role: 'assistant', text: "Map loaded from storage." }]);
            }
            // Reset navigation state
            setStartRoom(null);
            setEndRoom(null);
            setPath([]);
            setInstructions([]);
            setSelectedRoomDetails(null);
            playSound('success');
        } else {
            setMessages(prev => [...prev, { role: 'assistant', text: "No saved map found in storage." }]);
        }
    } catch (e) {
        playSound('error');
        setMessages(prev => [...prev, { role: 'assistant', text: "Failed to load map from local storage." }]);
    }
  };

  useEffect(() => {
    if (startRoom && endRoom) {
      calculatePath();
    } else {
        setPath([]);
        setInstructions([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startRoom, endRoom]);

  // Determine available floors
  const availableFloors = useMemo(() => {
    if (!mapData) return [1];
    const floors = new Set(mapData.rooms.map(r => r.floor || 1));
    return Array.from(floors).sort();
  }, [mapData]);

  // Monochrome Theme Classes
  const themeClasses = darkMode 
    ? { 
        bg: 'bg-neutral-950', 
        text: 'text-neutral-100', 
        panel: 'bg-neutral-900', 
        border: 'border-neutral-800', 
        input: 'bg-neutral-800', 
        hover: 'hover:bg-neutral-800',
        accent: 'bg-white text-black hover:bg-neutral-200',
        accentText: 'text-white'
      } 
    : { 
        bg: 'bg-white', 
        text: 'text-neutral-900', 
        panel: 'bg-white', 
        border: 'border-neutral-200', 
        input: 'bg-neutral-50', 
        hover: 'hover:bg-neutral-100',
        accent: 'bg-black text-white hover:bg-neutral-800',
        accentText: 'text-black'
      };

  return (
    <div className={`flex h-screen w-full overflow-hidden font-sans transition-colors duration-300 ${themeClasses.bg} ${themeClasses.text}`}>
      
      {/* Sidebar */}
      <div 
        className={`flex-shrink-0 ${themeClasses.panel} border-r ${themeClasses.border} flex flex-col z-40 shadow-xl transition-all duration-300 ease-in-out ${sidebarOpen ? 'w-96 translate-x-0' : 'w-0 -translate-x-full opacity-0'}`}
      >
        <div className={`p-4 border-b ${themeClasses.border} flex items-center justify-between`}>
           {!isSearching ? (
               <>
                    <div className="flex items-center gap-2">
                            <div className={`p-2 rounded-lg shadow-sm ${darkMode ? 'bg-white text-black' : 'bg-black text-white'}`}>
                                <Map className="w-5 h-5" />
                            </div>
                            <h1 className="text-lg font-bold tracking-tight">NaviGen 3D</h1>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={() => { setIsSearching(true); playSound('click'); }} className={`p-2 rounded-full ${themeClasses.hover} transition-colors`} title="Search Rooms">
                            <Search className="w-5 h-5 opacity-70" />
                        </button>
                        <button onClick={() => { setDarkMode(!darkMode); playSound('ui'); }} className={`p-2 rounded-full ${themeClasses.hover} transition-colors`}>
                            {darkMode ? <Sun className="w-5 h-5 text-neutral-400" /> : <Moon className="w-5 h-5 text-neutral-600" />}
                        </button>
                    </div>
               </>
           ) : (
               <div className="flex-1 flex items-center gap-2 animate-in fade-in duration-200">
                   <button onClick={() => { setIsSearching(false); setSearchQuery(""); playSound('ui'); }} className={`p-1.5 rounded-full ${themeClasses.hover}`}>
                       <ChevronLeft className="w-5 h-5" />
                   </button>
                   <div className="flex-1 relative">
                       <input 
                          autoFocus
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Find room..."
                          className={`w-full bg-transparent outline-none text-sm font-medium placeholder-opacity-50 ${darkMode ? 'placeholder-neutral-500' : 'placeholder-neutral-400'}`}
                       />
                   </div>
                   {searchQuery && (
                       <button onClick={() => setSearchQuery("")} className="p-1 opacity-50 hover:opacity-100">
                           <X className="w-4 h-4" />
                       </button>
                   )}
               </div>
           )}
        </div>

        {/* Content Area - Toggles between Main Chat and Search Results */}
        {!isSearching ? (
            <>
                {/* Theme Selector */}
                <div className="px-4 pt-4 pb-2">
                    <div className="relative">
                        <select
                            value={currentThemeId}
                            onChange={(e) => {
                                playSound('ui');
                                const theme = THEMES.find(t => t.id === e.target.value);
                                if (theme) setPrompt(theme.prompt);
                            }}
                            className={`w-full p-2.5 pl-3 pr-10 rounded-lg text-xs font-medium border appearance-none outline-none focus:ring-2 focus:ring-black/20 transition-all cursor-pointer ${
                                darkMode 
                                ? 'bg-neutral-800 border-neutral-700 text-neutral-200 hover:bg-neutral-700' 
                                : 'bg-neutral-50 border-neutral-200 text-neutral-600 hover:bg-neutral-100'
                            }`}
                        >
                            <option value="" disabled>Select a theme...</option>
                            {THEMES.map(t => (
                                <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                        </select>
                        <ChevronDown className={`absolute right-3 top-1/2 transform -translate-y-1/2 w-4 h-4 pointer-events-none ${darkMode ? 'text-neutral-400' : 'text-neutral-500'}`} />
                    </div>
                </div>

                {/* Save/Load Controls */}
                <div className="px-4 pb-2 flex gap-2">
                    <button 
                        onClick={handleSaveMap} 
                        disabled={!mapData} 
                        className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider transition-all border ${!mapData ? 'opacity-50 cursor-not-allowed' : 'hover:bg-opacity-80'} ${darkMode ? 'bg-neutral-800 border-neutral-700 text-white' : 'bg-neutral-50 border-neutral-200 text-neutral-800'}`}
                        title="Save map to local storage"
                    >
                        <Save className="w-3 h-3" /> Save
                    </button>
                    <button 
                        onClick={handleLoadMap} 
                        className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-wider transition-all border hover:bg-opacity-80 ${darkMode ? 'bg-neutral-800 border-neutral-700 text-white' : 'bg-neutral-50 border-neutral-200 text-neutral-800'}`}
                        title="Load map from local storage"
                    >
                        <FolderOpen className="w-3 h-3" /> Load
                    </button>
                </div>

                {/* Chat Area */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4" ref={chatScrollRef}>
                    {messages.map((msg, idx) => (
                        <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-[85%] p-3 rounded-2xl text-sm leading-relaxed shadow-sm ${
                                msg.role === 'user' 
                                ? `${themeClasses.accent} rounded-br-none` 
                                : `${darkMode ? 'bg-neutral-800 text-neutral-200' : 'bg-neutral-100 text-neutral-800'} rounded-bl-none`
                            }`}>
                                {msg.text}
                            </div>
                        </div>
                    ))}
                    {loading && (
                        <div className="flex justify-start">
                            <div className={`p-3 rounded-2xl rounded-bl-none text-sm ${darkMode ? 'bg-neutral-800' : 'bg-neutral-100'} flex items-center gap-2`}>
                                <Loader2 className="w-4 h-4 animate-spin text-neutral-500" /> Generating...
                            </div>
                        </div>
                    )}
                </div>

                {/* Input Area */}
                <div className={`p-4 border-t ${themeClasses.border}`}>
                    <div className="flex gap-2">
                        <input 
                            type="text"
                            value={prompt}
                            onChange={(e) => setPrompt(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                            placeholder="Describe a building..."
                            className={`flex-1 p-3 rounded-lg text-sm outline-none focus:ring-1 focus:ring-black/50 transition-all ${themeClasses.input} ${darkMode ? 'text-white placeholder-neutral-500' : 'text-neutral-900 placeholder-neutral-400'} border ${themeClasses.border}`}
                        />
                        <button 
                            onClick={handleSendMessage}
                            disabled={loading || !prompt.trim()}
                            className={`p-3 rounded-lg shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all ${themeClasses.accent}`}
                        >
                            <Send className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </>
        ) : (
            <div className="flex-1 overflow-y-auto p-4">
                {searchResults.length === 0 ? (
                     <div className="text-center opacity-50 text-sm mt-10">
                         {searchQuery ? "No rooms found." : "Type to search rooms..."}
                     </div>
                ) : (
                     <div className="space-y-2">
                         <h3 className="text-xs font-bold uppercase tracking-wider opacity-50 mb-3">Matching Rooms</h3>
                         {searchResults.map(room => (
                             <div 
                                key={room.id}
                                onClick={() => handleSearchResultClick(room)}
                                className={`p-3 rounded-xl border cursor-pointer transition-all ${darkMode ? 'border-neutral-800 hover:bg-neutral-800' : 'border-neutral-200 hover:bg-neutral-50'} flex items-center gap-3`}
                             >
                                 <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: room.color }} />
                                 <div className="flex-1 min-w-0">
                                     <div className="font-semibold text-sm truncate">{room.name}</div>
                                     <div className="text-xs opacity-60">Floor {room.floor} • {room.type}</div>
                                 </div>
                                 <ChevronLeft className="w-4 h-4 rotate-180 opacity-40" />
                             </div>
                         ))}
                     </div>
                )}
            </div>
        )}

        {/* Navigation Panel */}
        {mapData && !isSearching && (
            <div className={`border-t ${themeClasses.border} p-4 bg-opacity-50`}>
                <div className="flex items-center gap-2 mb-3">
                    <Navigation className="w-4 h-4 text-emerald-600" />
                    <h3 className="text-xs font-bold uppercase tracking-wider opacity-60">Route</h3>
                </div>
                
                <div className="space-y-2 mb-3">
                     <div className={`p-2 rounded-lg border text-xs flex items-center gap-2 ${darkMode ? 'border-neutral-800 bg-neutral-800' : 'border-neutral-100 bg-neutral-50'}`}>
                         <div className="w-2 h-2 rounded-full bg-green-500"></div>
                         <span className="opacity-80 truncate">{startRoom ? `${startRoom.name} (Flr ${startRoom.floor})` : 'Select Start Room'}</span>
                     </div>
                     <div className={`p-2 rounded-lg border text-xs flex items-center gap-2 ${darkMode ? 'border-neutral-800 bg-neutral-800' : 'border-neutral-100 bg-neutral-50'}`}>
                         <div className="w-2 h-2 rounded-full bg-red-500"></div>
                         <span className="opacity-80 truncate">{endRoom ? `${endRoom.name} (Flr ${endRoom.floor})` : 'Select Destination'}</span>
                     </div>
                </div>

                {instructions.length > 0 && (
                     <div className={`max-h-32 overflow-y-auto rounded-lg p-2 text-xs space-y-1 ${darkMode ? 'bg-black/20' : 'bg-neutral-100'}`}>
                         {instructions.map((inst, i) => (
                             <div key={i} className="flex gap-2">
                                 <span className="font-mono opacity-50">{i+1}.</span>
                                 <span>{inst}</span>
                             </div>
                         ))}
                     </div>
                )}
            </div>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 relative flex flex-col h-full overflow-hidden">
         {/* Top Bar for Mobile/Toggle - Placed absolutely in relation to Main Content */}
         <div className="absolute top-4 left-4 z-50">
             <button 
                onClick={() => { setSidebarOpen(!sidebarOpen); playSound('ui'); }}
                className={`p-2 rounded-lg shadow-lg border backdrop-blur-md transition-all duration-300 hover:scale-105 ${
                    darkMode ? 'bg-neutral-800/90 border-neutral-700 text-white' : 'bg-white/90 border-neutral-200 text-neutral-800'
                }`}
             >
                 {sidebarOpen ? <ChevronLeft className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
             </button>
         </div>

         <div className="flex-1 relative">
            <MapVisualizer 
                key={resetCameraTrigger} // Force re-render to reset camera
                mapData={previewMapData} // Use previewMapData to show edits in real-time
                path={path}
                startPoint={startRoom ? { x: startRoom.x, y: startRoom.y, floor: startRoom.floor } : null}
                endPoint={endRoom ? { x: endRoom.x, y: endRoom.y, floor: endRoom.floor } : null}
                onRoomClick={handleRoomClick}
                isFirstPerson={isFirstPerson}
                currentFloor={currentFloor}
                darkMode={darkMode}
                searchQuery={searchQuery}
                selectedRoomId={selectedRoomDetails?.id}
            />

            {/* Floor Switcher */}
            {mapData && availableFloors.length > 1 && (
                <div className={`absolute top-16 left-4 flex flex-col gap-2 pointer-events-auto backdrop-blur-md p-1.5 rounded-xl shadow-xl border animate-slide-in ${darkMode ? 'bg-neutral-800/80 border-neutral-700' : 'bg-white/90 border-white/20'}`}>
                    <div className="text-[9px] font-bold opacity-40 uppercase tracking-wider text-center py-1">Floors</div>
                    {availableFloors.map(f => (
                        <button
                            key={f}
                            onClick={() => { setCurrentFloor(f); playSound('click'); }}
                            className={`w-8 h-8 rounded-lg font-bold text-xs flex items-center justify-center transition-all ${
                                currentFloor === f 
                                ? themeClasses.accent
                                : `${darkMode ? 'bg-neutral-700 text-neutral-400 hover:bg-neutral-600' : 'bg-neutral-100 text-neutral-500 hover:bg-neutral-200'}`
                            }`}
                        >
                            {f}
                        </button>
                    ))}
                </div>
            )}
            
            {/* View Mode Toggle & Reset Camera */}
            {mapData && (
                <div className={`absolute bottom-8 left-1/2 transform -translate-x-1/2 flex gap-2 backdrop-blur-md p-1.5 rounded-full shadow-2xl border pointer-events-auto animate-slide-up ${darkMode ? 'bg-neutral-800/90 border-neutral-700' : 'bg-white/90 border-white/20'}`}>
                    <button 
                        onClick={() => { setIsFirstPerson(false); playSound('ui'); }}
                        className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition-all ${!isFirstPerson ? themeClasses.accent : 'opacity-70 hover:opacity-100'}`}
                    >
                        <Compass className="w-3 h-3" /> Orbit
                    </button>
                    <button 
                        onClick={() => { setIsFirstPerson(true); playSound('ui'); }}
                        className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition-all ${isFirstPerson ? themeClasses.accent : 'opacity-70 hover:opacity-100'}`}
                    >
                        <Eye className="w-3 h-3" /> Tour
                    </button>
                    <div className={`w-px mx-1 ${darkMode ? 'bg-neutral-700' : 'bg-neutral-300'}`}></div>
                    <button 
                        onClick={() => { setResetCameraTrigger(prev => prev + 1); playSound('ui'); }}
                        className="p-2 rounded-full hover:bg-black/10 transition-colors"
                        title="Reset Camera"
                    >
                        <RotateCcw className="w-4 h-4 opacity-70" />
                    </button>
                </div>
            )}

            {/* Room Details Floating Card - Resizable & Editable */}
            {selectedRoomDetails && (
                <div className={`absolute right-4 top-4 z-30 transition-all duration-300 ease-in-out ${isRoomCardMinimized ? 'w-auto' : 'w-80'} animate-slide-in`}>
                     <div className={`rounded-xl shadow-2xl overflow-hidden backdrop-blur-md border glass-panel flex flex-col max-h-[90vh] ${darkMode ? 'bg-neutral-900/95 border-neutral-700 text-neutral-100' : 'bg-white/95 border-white/40 text-neutral-900'}`}>
                        
                        {/* Minimized View */}
                        {isRoomCardMinimized ? (
                             <div className="p-3 flex items-center gap-3">
                                 <div className="w-3 h-3 rounded-full" style={{ backgroundColor: selectedRoomDetails.color }} />
                                 <span className="font-bold text-sm whitespace-nowrap">{selectedRoomDetails.name}</span>
                                 <button onClick={handleExpandRoomCard} className="p-1 hover:bg-black/10 rounded">
                                     <Maximize2 className="w-4 h-4 opacity-60" />
                                 </button>
                                 <button onClick={() => setSelectedRoomDetails(null)} className="p-1 hover:bg-black/10 rounded text-red-500">
                                     <X className="w-4 h-4" />
                                 </button>
                             </div>
                        ) : (
                            /* Expanded View */
                            <>
                                <div 
                                    className="h-24 w-full relative transition-all flex-shrink-0"
                                    style={{ backgroundColor: selectedRoomDetails.color }}
                                >
                                    <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-t from-black/60 to-transparent"></div>
                                    
                                    <div className="absolute top-2 right-2 flex gap-1 z-10">
                                        <button 
                                            onClick={() => { setIsEditingRoom(!isEditingRoom); playSound('ui'); }}
                                            className={`p-1.5 rounded-full text-white transition-colors backdrop-blur-sm ${isEditingRoom ? 'bg-white/20 ring-1 ring-white' : 'bg-black/20 hover:bg-black/40'}`}
                                            title="Edit Room"
                                        >
                                            <Edit2 className="w-3 h-3" />
                                        </button>
                                        <button 
                                            onClick={() => { setIsRoomCardMinimized(true); playSound('ui'); }}
                                            className="p-1.5 bg-black/20 hover:bg-black/40 rounded-full text-white transition-colors backdrop-blur-sm"
                                            title="Minimize"
                                        >
                                            <Minus className="w-3 h-3" />
                                        </button>
                                        <button 
                                            onClick={() => { setSelectedRoomDetails(null); playSound('ui'); }}
                                            className="p-1.5 bg-black/20 hover:bg-black/40 rounded-full text-white transition-colors backdrop-blur-sm"
                                            title="Close"
                                        >
                                            <X className="w-3 h-3" />
                                        </button>
                                    </div>
                                    
                                    <div className="absolute bottom-3 left-4 text-white drop-shadow-md pr-12 w-full">
                                        {!isEditingRoom ? (
                                            <div className="font-bold text-lg leading-tight truncate">{selectedRoomDetails.name}</div>
                                        ) : (
                                            <input 
                                                value={editForm.name}
                                                onChange={(e) => setEditForm({...editForm, name: e.target.value})}
                                                className="w-[85%] bg-black/40 border border-white/30 rounded px-2 py-1 text-sm text-white placeholder-white/50 focus:outline-none focus:border-white"
                                                placeholder="Room Name"
                                            />
                                        )}
                                    </div>
                                </div>
                                
                                <div className="p-5 overflow-y-auto custom-scrollbar flex-1">
                                    {!isEditingRoom ? (
                                        <>
                                            <p className="opacity-70 text-xs mb-5 leading-relaxed max-h-24 overflow-y-auto custom-scrollbar">
                                                {selectedRoomDetails.description || "No description available for this room."}
                                            </p>
                                            <div className="grid grid-cols-2 gap-3 mb-5">
                                                <div className={`p-2.5 rounded-xl border ${darkMode ? 'bg-neutral-800/50 border-neutral-700' : 'bg-neutral-50 border-neutral-100'}`}>
                                                    <div className="text-[9px] uppercase font-bold opacity-40 mb-0.5">Floor</div>
                                                    <div className="font-semibold text-sm">Level {selectedRoomDetails.floor || 1}</div>
                                                </div>
                                                <div className={`p-2.5 rounded-xl border ${darkMode ? 'bg-neutral-800/50 border-neutral-700' : 'bg-neutral-50 border-neutral-100'}`}>
                                                    <div className="text-[9px] uppercase font-bold opacity-40 mb-0.5">Type</div>
                                                    <div className="font-semibold text-sm capitalize">{selectedRoomDetails.type}</div>
                                                </div>
                                            </div>

                                            <div className="flex gap-2">
                                                <button 
                                                    onClick={handleSetStart}
                                                    className="flex-1 py-2.5 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-bold uppercase tracking-wider shadow-lg transition-all active:scale-95"
                                                >
                                                    Start
                                                </button>
                                                <button 
                                                    onClick={handleSetEnd}
                                                    className="flex-1 py-2.5 bg-neutral-900 hover:bg-black text-white rounded-xl text-xs font-bold uppercase tracking-wider shadow-lg transition-all active:scale-95"
                                                >
                                                    End
                                                </button>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="space-y-4">
                                            {/* Standard Edit Fields */}
                                            <div className="space-y-3 pb-4 border-b border-neutral-200 dark:border-neutral-700">
                                                <div>
                                                    <label className="text-[10px] uppercase font-bold opacity-50 block mb-1">Color</label>
                                                    <div className="flex gap-2 items-center">
                                                        <input 
                                                            type="color" 
                                                            value={editForm.color}
                                                            onChange={(e) => setEditForm({...editForm, color: e.target.value})}
                                                            className="w-8 h-8 rounded cursor-pointer border-0 p-0"
                                                        />
                                                        <span className="text-xs opacity-60 font-mono">{editForm.color}</span>
                                                    </div>
                                                </div>
                                                <div>
                                                    <label className="text-[10px] uppercase font-bold opacity-50 block mb-1">Description</label>
                                                    <textarea 
                                                        value={editForm.description}
                                                        onChange={(e) => setEditForm({...editForm, description: e.target.value})}
                                                        className={`w-full text-xs p-2 rounded border focus:outline-none focus:ring-1 focus:ring-black/20 ${darkMode ? 'bg-neutral-800 border-neutral-700' : 'bg-neutral-50 border-neutral-200'}`}
                                                        rows={2}
                                                    />
                                                </div>
                                            </div>

                                            {/* Feature Editor */}
                                            <div>
                                                <label className="text-[10px] uppercase font-bold opacity-50 block mb-2">Features</label>
                                                <div className="flex gap-2 mb-3">
                                                    <button onClick={() => addFeature('door')} className={`flex-1 p-2 rounded-lg border hover:bg-opacity-50 flex justify-center items-center ${darkMode ? 'border-neutral-700 bg-neutral-800' : 'border-neutral-200 bg-neutral-50'}`} title="Add Door">
                                                        <DoorOpen className="w-4 h-4" />
                                                    </button>
                                                    <button onClick={() => addFeature('window')} className={`flex-1 p-2 rounded-lg border hover:bg-opacity-50 flex justify-center items-center ${darkMode ? 'border-neutral-700 bg-neutral-800' : 'border-neutral-200 bg-neutral-50'}`} title="Add Window">
                                                        <AppWindow className="w-4 h-4" />
                                                    </button>
                                                    <button onClick={() => addFeature('table')} className={`flex-1 p-2 rounded-lg border hover:bg-opacity-50 flex justify-center items-center ${darkMode ? 'border-neutral-700 bg-neutral-800' : 'border-neutral-200 bg-neutral-50'}`} title="Add Table">
                                                        <LayoutTemplate className="w-4 h-4" />
                                                    </button>
                                                    <button onClick={() => addFeature('chair')} className={`flex-1 p-2 rounded-lg border hover:bg-opacity-50 flex justify-center items-center ${darkMode ? 'border-neutral-700 bg-neutral-800' : 'border-neutral-200 bg-neutral-50'}`} title="Add Chair">
                                                        <Armchair className="w-4 h-4" />
                                                    </button>
                                                </div>

                                                <div className="space-y-2 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                                                    {editForm.features.map((feature, idx) => (
                                                        <div key={idx} className={`p-2 rounded-lg border text-xs ${darkMode ? 'bg-neutral-800/50 border-neutral-700' : 'bg-neutral-50 border-neutral-200'}`}>
                                                            <div className="flex justify-between items-center mb-2">
                                                                <div className="flex items-center gap-2 capitalize font-semibold">
                                                                    {feature.type === 'door' && <DoorOpen className="w-3 h-3 opacity-70" />}
                                                                    {feature.type === 'window' && <AppWindow className="w-3 h-3 opacity-70" />}
                                                                    {feature.type === 'table' && <LayoutTemplate className="w-3 h-3 opacity-70" />}
                                                                    {feature.type === 'chair' && <Armchair className="w-3 h-3 opacity-70" />}
                                                                    {feature.type}
                                                                </div>
                                                                <button onClick={() => removeFeature(idx)} className="text-red-500 hover:text-red-700">
                                                                    <Trash2 className="w-3 h-3" />
                                                                </button>
                                                            </div>
                                                            
                                                            {/* Controls */}
                                                            {(feature.type === 'door' || feature.type === 'window') ? (
                                                                <div className="space-y-2">
                                                                     <div className="flex gap-1">
                                                                         <button onClick={() => snapFeatureToWall(idx, 'N')} className={`flex-1 py-1 text-[10px] font-bold rounded ${darkMode ? 'bg-neutral-700 hover:bg-neutral-600' : 'bg-white border hover:bg-neutral-50'}`}>N</button>
                                                                         <button onClick={() => snapFeatureToWall(idx, 'S')} className={`flex-1 py-1 text-[10px] font-bold rounded ${darkMode ? 'bg-neutral-700 hover:bg-neutral-600' : 'bg-white border hover:bg-neutral-50'}`}>S</button>
                                                                         <button onClick={() => snapFeatureToWall(idx, 'W')} className={`flex-1 py-1 text-[10px] font-bold rounded ${darkMode ? 'bg-neutral-700 hover:bg-neutral-600' : 'bg-white border hover:bg-neutral-50'}`}>W</button>
                                                                         <button onClick={() => snapFeatureToWall(idx, 'E')} className={`flex-1 py-1 text-[10px] font-bold rounded ${darkMode ? 'bg-neutral-700 hover:bg-neutral-600' : 'bg-white border hover:bg-neutral-50'}`}>E</button>
                                                                     </div>
                                                                     <div className="flex items-center gap-2">
                                                                        <span className="opacity-50 w-4">Off</span>
                                                                        <input 
                                                                            type="range" 
                                                                            min={-(selectedRoomDetails?.width || 10)/2} 
                                                                            max={(selectedRoomDetails?.width || 10)/2} 
                                                                            step="0.1"
                                                                            value={(feature.rotation === 90 || feature.rotation === 270) ? feature.y : feature.x} // If rotated (E/W), offset is Y, else X
                                                                            onChange={(e) => {
                                                                                const val = parseFloat(e.target.value);
                                                                                if (feature.rotation === 90 || feature.rotation === 270) {
                                                                                    updateFeature(idx, { y: val });
                                                                                } else {
                                                                                    updateFeature(idx, { x: val });
                                                                                }
                                                                            }}
                                                                            className="flex-1 h-1 bg-neutral-300 rounded-lg appearance-none cursor-pointer"
                                                                        />
                                                                     </div>
                                                                </div>
                                                            ) : (
                                                                <div className="grid grid-cols-2 gap-2">
                                                                    <div className="flex items-center gap-1">
                                                                        <span className="opacity-50 w-3">X</span>
                                                                        <input 
                                                                            type="range" 
                                                                            min={-(selectedRoomDetails?.width || 10)/2} 
                                                                            max={(selectedRoomDetails?.width || 10)/2} 
                                                                            step="0.1"
                                                                            value={feature.x} 
                                                                            onChange={(e) => updateFeature(idx, { x: parseFloat(e.target.value) })}
                                                                            className="flex-1 h-1 bg-neutral-300 rounded-lg appearance-none cursor-pointer"
                                                                        />
                                                                    </div>
                                                                    <div className="flex items-center gap-1">
                                                                        <span className="opacity-50 w-3">Y</span>
                                                                        <input 
                                                                            type="range" 
                                                                            min={-(selectedRoomDetails?.height || 10)/2} 
                                                                            max={(selectedRoomDetails?.height || 10)/2} 
                                                                            step="0.1"
                                                                            value={feature.y} 
                                                                            onChange={(e) => updateFeature(idx, { y: parseFloat(e.target.value) })}
                                                                            className="flex-1 h-1 bg-neutral-300 rounded-lg appearance-none cursor-pointer"
                                                                        />
                                                                    </div>
                                                                    <div className="col-span-2 flex items-center gap-1">
                                                                        <span className="opacity-50 w-3">R</span>
                                                                        <input 
                                                                            type="range" min="0" max="360" step="15"
                                                                            value={feature.rotation} 
                                                                            onChange={(e) => updateFeature(idx, { rotation: parseFloat(e.target.value) })}
                                                                            className="flex-1 h-1 bg-neutral-300 rounded-lg appearance-none cursor-pointer"
                                                                        />
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </div>
                                                    ))}
                                                    {editForm.features.length === 0 && (
                                                        <div className="text-center opacity-40 text-[10px] italic py-2">No features added.</div>
                                                    )}
                                                </div>
                                            </div>

                                            <button 
                                                onClick={saveRoomChanges}
                                                className={`w-full py-2 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 ${darkMode ? 'bg-white text-black hover:bg-neutral-200' : 'bg-black text-white hover:bg-neutral-800'}`}
                                            >
                                                <Check className="w-3 h-3" /> Save Changes
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
         </div>
      </div>
    </div>
  );
};

export default App;