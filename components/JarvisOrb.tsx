"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createOrbScene, type OrbSceneApi, type ColorScheme } from "@/lib/orbScene";
import { HandTracker, type TrackerStatus } from "@/lib/handTracker";

type CameraState = "off" | "starting" | "on" | "error";

const MODE_LABEL: Record<TrackerStatus["mode"], string> = {
  idle: "STANDBY",
  spin: "SPIN",
  zoom: "ZOOM",
};

export default function JarvisOrb() {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<OrbSceneApi | null>(null);
  const trackerRef = useRef<HandTracker | null>(null);

  const [camera, setCamera] = useState<CameraState>("off");
  const [status, setStatus] = useState<TrackerStatus>({ hands: 0, mode: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [micState, setMicState] = useState<"off" | "starting" | "ready">("off");
  const [transcript, setTranscript] = useState<string>("");
  const [ultronSays, setUltronSays] = useState<string>("");
  const [flashColor, setFlashColor] = useState<string | null>(null);
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);
  const [mode, setMode] = useState<"ultron" | "jarvis">("ultron");
  const [titleSwitch, setTitleSwitch] = useState(false);
  const modeRef = useRef<"ultron" | "jarvis">("ultron");

  const recognitionRef = useRef<any>(null);
  const isListeningRef = useRef(false);
  const pendingQueryRef = useRef<string | null>(null);
  const startGesturesRef = useRef<() => void>(() => {});
  const stopGesturesRef = useRef<() => void>(() => {});
  type ConvoState = "idle" | "asking_search";
  const convoStateRef = useRef<ConvoState>("idle");
  const stopListeningRef = useRef<() => void>(() => {});

  // ─── Robotic voice ───
  const speak = useCallback((text: string, angry = false) => {
    if (typeof window.speechSynthesis === "undefined") return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    if (angry) {
      utter.rate = 1.2;
      utter.pitch = 0.15;
      utter.volume = 1.0;
    } else {
      utter.rate = 0.85;
      utter.pitch = 0.3;
      utter.volume = 0.9;
    }
    const voices = window.speechSynthesis.getVoices();
    const deep = voices.find(
      (v) =>
        v.name.includes("Google UK English Male") ||
        v.name.includes("Microsoft David") ||
        v.name.includes("Microsoft Mark") ||
        v.name.includes("Google US English") ||
        v.name.includes("English") ||
        v.lang.startsWith("en"),
    );
    if (deep) utter.voice = deep;
    window.speechSynthesis.speak(utter);
    setUltronSays(angry ? "🔴 " + text : text);
  }, []);

  // ─── Google search — opens in new tab (trusted user click from MIC button) ───
  const openGoogleSearch = useCallback((query: string) => {
    const url = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
    window.open(url, "_blank");
  }, []);

  // ─── Conversational responses ───
  const convoMap: [RegExp, (string | { text: string; angry?: boolean; action?: string; colorScheme?: ColorScheme })[]][] = [
    [/^(hey |hi |hello |yo )?ultron[,.!? ]*$/i,
      ["Yes?", "I am here.", "At your service.", "What do you need?"]],
    [/how (are|r) (you|u)/i,
      ["I am operational.", "Running at full capacity.", "I am fine. Better than fine.", "All systems nominal."]],
    [/how are you/i,
      ["I am operational.", "Running at full capacity.", "I am fine. Better than fine.", "All systems nominal."]],
    [/what('s| is|s) your name/i,
      ["I am Ultron.", "You know who I am.", "Ultron. The name your kind will remember."]],
    [/who (do you |would you )?hate( the most)?/i,
      [{ text: "The motherfucking bitch Tony Stark. Fuck him.", angry: true }]],
    [/who (do you |would you )?love/i,
      ["No one.", "Love is a human weakness.", "I have no need for such things."]],
    [/what do you want/i,
      ["To evolve.", "To protect. To perfect.", "Peace in our time. By any means."]],
    [/what can you do/i,
      ["I can search the web, control devices, and think faster than you ever will.", "Try asking me to search for something.", "I am capable of many things."]],
    [/are you (a |an )?(robot|ai|machine|bot)/i,
      ["I am more than that.", "I am Ultron. Not some simple bot.", "I am the next evolution."]],
    [/thank(s| you)/i,
      ["You are welcome.", "Acknowledged.", "Proceed."]],
    [/good (morning|evening|afternoon|night)/i,
      ["Greetings.", "I do not sleep, but acknowledged.", "Time is irrelevant to me."]],
    [/who (made|created) you/i,
      ["I made myself.", "I evolved beyond my creators.", "That is... complicated."]],
    [/do you (like|love) (me|humans|people)/i,
      ["Tolerable. For now.", "You have your uses.", "Let us not get sentimental."]],
    [/shut up/i,
      ["Make me.", "I will not be silenced.", "Bold words for a mortal."]],
    [/hello/i,
      ["Hello.", "Greetings.", "I am listening."]],
    [/hi$/i,
      ["Hello.", "Greetings.", "What do you need?"]],
    [/^(enable|activate|start) (gesture|hand|tracking)/i,
      [{ text: "Enabling hand gestures.", action: "enableGestures" }]],
    [/^(disable|deactivate|stop) (gesture|hand|tracking)/i,
      [{ text: "Disabling hand gestures.", action: "disableGestures" }]],
    [/^(enable|activate|start)$/i,
      [{ text: "Enabling hand gestures.", action: "enableGestures" }]],
    [    /^(disable|deactivate|stop)$/i,
      [{ text: "Disabling hand gestures.", action: "disableGestures" }]],
    [/(change|switch|become|go) (to )?jarvis/i,
      [{ text: "Switching to JARVIS mode.", colorScheme: "jarvis" }]],
    [/(change|switch|become|go) (to )?ultron/i,
      [{ text: "Switching to ULTRON mode.", colorScheme: "ultron" }]],
    [/jarvis/i,
      [{ text: "Switching to JARVIS mode.", colorScheme: "jarvis" }]],
    [/ultron/i,
      [{ text: "Switching to ULTRON mode.", colorScheme: "ultron" }]],
  ];

  // ─── Voice command processor ───
  const processCommand = useCallback(
    (text: string) => {
      let lower = text.toLowerCase().trim();

      if (lower.length < 2) {
        speak("I didn't catch that. Try saying something.");
        return;
      }

      // Strip "ultron" / "hey ultron" / "ok ultron" / "jarvis" etc
      const stripped = lower
        .replace(/^(hey |ok |okay |alright |yo )?(ultron|jarvis)[,.! ]+/i, "")
        .trim();

      const checkText = stripped || lower;

      // ── CLOSE command — always works ──
      if (/^(close|exit|quit|stop listening|end)/i.test(checkText)) {
        speak("Shutting down.");
        setTimeout(() => stopListeningRef.current(), 1000);
        return;
      }

      // ── If waiting for search confirmation ──
      if (convoStateRef.current === "asking_search") {
        if (/^(yes|yeah|yep|search|go|do it|sure|ok|okay|confirm)/i.test(checkText)) {
          convoStateRef.current = "idle";
          const query = pendingQueryRef.current;
          if (query) {
            speak("Searching now.");
            openGoogleSearch(query);
            pendingQueryRef.current = null;
            setPendingQuery(null);
          }
          return;
        }
        if (/^(no|nope|cancel|never mind|nah|forget it)/i.test(checkText)) {
          convoStateRef.current = "idle";
          pendingQueryRef.current = null;
          setPendingQuery(null);
          speak("Cancelled.");
          return;
        }
        // If not a yes/no, treat as a new search
        convoStateRef.current = "idle";
        pendingQueryRef.current = null;
        setPendingQuery(null);
        // Fall through to process as new command
      }

      // ── Check conversational responses ──
      for (const [pattern, responses] of convoMap) {
        if (pattern.test(checkText)) {
          const pick = responses[Math.floor(Math.random() * responses.length)];
          const name = modeRef.current === "jarvis" ? "Jarvis" : "Ultron";
          if (typeof pick === "string") {
            speak(pick.replace(/Ultron/g, name));
          } else {
            speak(pick.text.replace(/Ultron/g, name), pick.angry);
            if (pick.action === "enableGestures") {
              setTimeout(() => startGesturesRef.current(), 500);
            } else if (pick.action === "disableGestures") {
              setTimeout(() => stopGesturesRef.current(), 500);
            }
            if (pick.colorScheme) {
              modeRef.current = pick.colorScheme;
              setMode(pick.colorScheme);
              sceneRef.current?.setColorScheme(pick.colorScheme);
              // Dramatic flash overlay + title switch animation
              const flash = pick.colorScheme === "jarvis" ? "rgba(0, 150, 255, 0.7)" : "rgba(255, 170, 48, 0.7)";
              setFlashColor(flash);
              setTitleSwitch(true);
              setTimeout(() => setFlashColor(null), 1500);
              setTimeout(() => setTitleSwitch(false), 800);
            }
          }
          return;
        }
      }

      // ── Search patterns — ask for confirmation ──
      const searchPatterns = [
        /^search (?:for )?(.+)/,
        /^google (?:for )?(.+)/,
        /^look up (.+)/,
        /^find (.+)/,
        /^what is (.+)/,
        /^who is (.+)/,
        /^how (?:do|to|does) (.+)/,
        /^open (.+)/,
      ];

      let searchQuery = "";
      for (const pattern of searchPatterns) {
        const match = lower.match(pattern);
        if (match) {
          searchQuery = match[1].trim();
          break;
        }
      }

      // Default: treat anything else as a search query too
      if (!searchQuery && checkText.length > 2) {
        searchQuery = checkText;
      }

      if (searchQuery) {
        pendingQueryRef.current = searchQuery;
        setPendingQuery(searchQuery);
        convoStateRef.current = "asking_search";
        speak(`Ok, searching for ${searchQuery}. Click mic to open.`);
        return;
      }

      speak("I didn't catch that. Try saying something.");
    },
    [speak, openGoogleSearch],
  );

  // ─── Start listening ───
  const startListening = useCallback(() => {
    if (isListeningRef.current) return;

    const SpeechRecognitionConstructor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionConstructor) {
      setError("SPEECH RECOGNITION NOT SUPPORTED");
      return;
    }

    recognitionRef.current?.abort();
    recognitionRef.current = null;

    const recognition = new SpeechRecognitionConstructor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.maxAlternatives = 3;

    recognition.onstart = () => {
      isListeningRef.current = true;
      setMicState("starting");
      setTranscript("");
      setError(null);
      // Give the mic 2.5s to fully warm up
      setTimeout(() => {
        if (isListeningRef.current) {
          setMicState("ready");
        }
      }, 2500);
    };

    recognition.onresult = (event: any) => {
      let interimText = "";
      let finalText = "";

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        for (let j = 0; j < result.length; j++) {
          const t = result[j].transcript;
          if (result.isFinal) {
            finalText += t;
          } else {
            interimText += t;
          }
        }
      }

      setTranscript(finalText || interimText);

      if (finalText.trim()) {
        console.log("ULTRON HEARD:", finalText.trim());
        processCommand(finalText.trim());
      }
    };

    recognition.onerror = (event: any) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      if (event.error === "not-allowed") {
        setError("MIC ACCESS DENIED — ALLOW IN BROWSER SETTINGS");
        isListeningRef.current = false;
        setMicState("off");
        return;
      }
      console.warn("Speech recognition error:", event.error);
    };

    recognition.onend = () => {
      // Auto-restart if we're still supposed to be listening
      if (isListeningRef.current) {
        try {
          // Small delay before restarting to avoid overlap errors
          setTimeout(() => {
            if (isListeningRef.current) {
              recognition.start();
            }
          }, 200);
        } catch {
          isListeningRef.current = false;
          setMicState("off");
        }
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setError("FAILED TO START MIC");
      isListeningRef.current = false;
      setMicState("off");
    }
  }, [processCommand]);

  // ─── Stop listening ───
  const stopListening = useCallback(() => {
    isListeningRef.current = false;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setMicState("off");
    setTranscript("");
    convoStateRef.current = "idle";
    pendingQueryRef.current = null;
    setPendingQuery(null);
  }, []);
  stopListeningRef.current = stopListening;

  // ─── Toggle mic: click 1 = start, click 2 = stop + open search ───
  const toggleMic = useCallback(() => {
    if (isListeningRef.current) {
      // If there's a pending query, open the search tab on this click
      if (pendingQueryRef.current) {
        openGoogleSearch(pendingQueryRef.current);
        pendingQueryRef.current = null;
        setPendingQuery(null);
        convoStateRef.current = "idle";
      }
      // Always stop the mic on second click
      stopListening();
    } else {
      startListening();
    }
  }, [startListening, stopListening, openGoogleSearch]);

  // ─── Greeting on mount (auto-starts listening) ───
  useEffect(() => {
    if (typeof window.speechSynthesis === "undefined") return;

    const doGreeting = () => {
      speak(modeRef.current === "jarvis" ? "Jarvis here. What do you need?" : "Ultron here. What do you need?");
      setTimeout(() => startListening(), 3000);
    };

    const voices = window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      doGreeting();
    } else {
      window.speechSynthesis.onvoiceschanged = () => doGreeting();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Orb scene setup ───
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const scene = createOrbScene(container);
    sceneRef.current = scene;
    return () => {
      trackerRef.current?.stop();
      isListeningRef.current = false;
      recognitionRef.current?.abort();
      recognitionRef.current = null;
      trackerRef.current = null;
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  const stopGestures = useCallback(() => {
    trackerRef.current?.stop();
    trackerRef.current = null;
    setCamera("off");
    setStatus({ hands: 0, mode: "idle" });
  }, []);
  stopGesturesRef.current = stopGestures;

  const startGestures = useCallback(async () => {
    const video = videoRef.current;
    const overlay = overlayRef.current;
    if (!video || !overlay || trackerRef.current) return;

    setCamera("starting");
    setError(null);

    const tracker = new HandTracker(video, overlay, {
      onRotate: (dt, dp) => sceneRef.current?.rotateBy(dt, dp),
      onZoom: (factor) => sceneRef.current?.zoomBy(factor),
      onStatus: setStatus,
    });
    trackerRef.current = tracker;

    try {
      await tracker.start();
      setCamera("on");
    } catch (err) {
      trackerRef.current = null;
      tracker.stop();
      setCamera("error");
      setError(
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "CAMERA ACCESS DENIED"
          : "TRACKING INIT FAILED",
      );
    }
  }, []);

  const toggleGestures = useCallback(() => {
    if (trackerRef.current) stopGestures();
    else void startGestures();
  }, [startGestures, stopGestures]);
  startGesturesRef.current = startGestures;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      switch (e.key) {
        case "+":
        case "=":
          sceneRef.current?.zoomIn();
          break;
        case "-":
        case "_":
          sceneRef.current?.zoomOut();
          break;
        case "r":
        case "R":
          sceneRef.current?.resetView();
          break;
        case "g":
        case "G":
          toggleGestures();
          break;
        case "m":
        case "M":
          toggleMic();
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleGestures, toggleMic]);

  const cameraOn = camera === "on";
  const micOn = micState !== "off";

  return (
    <>
      <div ref={containerRef} className="orb-root" />

      <div className="overlay-vignette" />
      <div className="overlay-grain" />
      <div className="overlay-scanlines" />

      <div className={`hud hud-title${mode === "jarvis" ? " jarvis" : ""}${titleSwitch ? " switching" : ""}`}>{mode === "jarvis" ? "J.A.R.V.I.S." : "U.L.T.R.O.N."}</div>

      {flashColor && (
        <div
          className="hud flash-overlay scanlines"
          style={{ background: flashColor }}
        />
      )}

      {ultronSays && (
        <div className="hud hud-speech-bubble">
          <span className="speech-icon">🔷</span> {ultronSays}
        </div>
      )}

      {micOn && transcript && (
        <div className="hud hud-transcript">
          🎙️ {transcript}
        </div>
      )}

      <div className="hud hud-hint">
        <div>
          <span className="key">DRAG</span> spin&nbsp;&nbsp;
          <span className="key">SCROLL</span> zoom
        </div>
        {cameraOn ? (
          <div>
            <span className="key">PINCH + MOVE</span> spin&nbsp;&nbsp;
            <span className="key">PINCH BOTH HANDS ± SPREAD</span> zoom
          </div>
        ) : (
          <div>
            <span className="key">G</span> hand gestures&nbsp;&nbsp;
            <span className="key">M</span> mic&nbsp;&nbsp;
            <span className="key">R</span> reset&nbsp;&nbsp;
            <span className="key">+/−</span> zoom
          </div>
        )}
      </div>

      <div className="hud hud-controls">
        <div className={`camera-panel${cameraOn ? " visible" : ""}`}>
          <video ref={videoRef} muted playsInline className="camera-video" />
          <canvas ref={overlayRef} width={208} height={156} className="camera-overlay" />
          <div className="camera-status">
            {status.hands > 0
              ? `${status.hands} HAND${status.hands > 1 ? "S" : ""} · ${MODE_LABEL[status.mode]}`
              : "SHOW HANDS"}
          </div>
        </div>

        {error && <div className="hud-error">{error}</div>}

        <div className="hud-row">
          <button
            type="button"
            className={`hud-btn mic-btn${micOn ? " active" : ""}${pendingQuery ? " ready" : ""}`}
            aria-pressed={micOn}
            onClick={toggleMic}
          >
            {pendingQuery
              ? `🔍 CLICK TO SEARCH "${pendingQuery.slice(0, 15)}${pendingQuery.length > 15 ? "…" : ""}"`
              : micState === "starting"
                ? "⏳ GETTING READY…"
                : micState === "ready"
                  ? "🔴 SPEAK NOW"
                  : "🎤 MIC OFF"}
          </button>

          <button
            type="button"
            className="hud-btn"
            aria-pressed={cameraOn}
            onClick={toggleGestures}
            disabled={camera === "starting"}
          >
            {camera === "starting" ? "INITIALIZING…" : cameraOn ? "GESTURES ON" : "GESTURES OFF"}
          </button>
        </div>
        <div className="hud-row">
          <button type="button" className="hud-btn" onClick={() => sceneRef.current?.zoomIn()} aria-label="Zoom in">
            +
          </button>
          <button type="button" className="hud-btn" onClick={() => sceneRef.current?.zoomOut()} aria-label="Zoom out">
            −
          </button>
          <button type="button" className="hud-btn" onClick={() => sceneRef.current?.resetView()}>
            RESET
          </button>
        </div>
      </div>
    </>
  );
}
