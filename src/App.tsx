/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { generateImages, ImageOptions, ReplicateModel } from './services/replicate';
import {
  MODELS, MODEL_LIST, ImageQuality, DEFAULT_IMAGE_QUALITY,
  ImageComplexity, DEFAULT_IMAGE_COMPLEXITY,
} from './services/models';
import {
  Loader2, Download, Sparkles, Image as ImageIcon,
  Settings2, Sliders, Layout, Zap,
  Camera, Maximize, Sun, Palette, Brush, ChevronRight, ChevronLeft,
  Upload, Link as LinkIcon, Clipboard, X, Plus, ZoomIn, ZoomOut, RotateCcw, Cpu
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

import { PixelTrail } from './components/ui/pixel-trail';
import { TextScramble } from './components/ui/text-scramble';
import { useScreenSize } from './components/hooks/use-screen-size';
import { Textarea } from './components/ui/textarea';
import { Label } from './components/ui/label';
import { Input } from './components/ui/input';
import {
  MorphingDialog,
  MorphingDialogTrigger,
  MorphingDialogContent,
  MorphingDialogTitle,
  MorphingDialogImage,
  MorphingDialogSubtitle,
  MorphingDialogClose,
  MorphingDialogDescription,
  MorphingDialogContainer,
} from './components/ui/morphing-dialog';

interface AdvancedFieldProps {
  icon: React.ReactNode;
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  chips: string[];
}

function AdvancedField({ icon, id, label, placeholder, value, onChange, chips }: AdvancedFieldProps) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center">
        <Label htmlFor={id} className="text-[10px] font-black text-[#8D6E63] uppercase flex items-center gap-1">
          {icon} {label}
        </Label>
        {value && (
          <button
            onClick={() => onChange('')}
            className="text-[10px] font-bold text-[#8D6E63]/70 hover:text-red-500 hover:underline"
          >
            Clear
          </button>
        )}
      </div>
      <Input
        id={id}
        type="text" placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-[#FDF5E6] border-[#D7CCC8] rounded-xl p-3 text-sm outline-none focus-visible:ring-[#4CAF50] focus-visible:ring-offset-0"
      />
      <div className="flex flex-wrap gap-1.5">
        {chips.map(chip => {
          const active = value === chip;
          return (
            <button
              key={chip}
              onClick={() => onChange(active ? '' : chip)}
              className={`text-[10px] px-2.5 py-1 rounded-full border transition-all ${
                active
                  ? 'bg-[#FFF9C4] border-[#FBC02D] text-[#F57F17] font-bold'
                  : 'bg-white border-[#EFEBE9] text-[#8D6E63] hover:border-[#FBC02D] hover:text-[#F57F17]'
              }`}
            >
              {chip}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface GeneratedImage {
  src: string;
  prompt: string;
  model: ReplicateModel;
  modelLabel: string;
  aspectRatio: string;
  resolution: string;
  quality?: ImageQuality;
  complexity?: ImageComplexity;
  thinkingLevel?: 'high' | 'minimal';
  transparentBackground?: boolean;
  createdAt: number;
  seed?: number;
  negativePrompt?: string;
  advanced?: { camera?: string; angle?: string; lighting?: string; filter?: string; style?: string };
}

export default function App() {
  const [prompt, setPrompt] = useState('');
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [referenceImages, setReferenceImages] = useState<string[]>([]);
  const [baseImage, setBaseImage] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [previewIdx, setPreviewIdx] = useState<number | null>(null);
  const [zoomScale, setZoomScale] = useState(1);
  const [zoomOffset, setZoomOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Tabs
  const [activeTab, setActiveTab] = useState<'basic' | 'advanced'>('basic');

  // Basic Options
  const [imageCount, setImageCount] = useState(1);
  const [arIndex, setArIndex] = useState(0);
  const [resIndex, setResIndex] = useState(0);
  const [mode, setMode] = useState<'normal' | 'batch'>('normal');
  const [model, setModel] = useState<ReplicateModel>('google/nano-banana-2');

  const [qualityByModel, setQualityByModel] = useState<Partial<Record<ReplicateModel, ImageQuality>>>({});
  const currentQuality = qualityByModel[model] ?? DEFAULT_IMAGE_QUALITY;
  const [complexityByModel, setComplexityByModel] = useState<Partial<Record<ReplicateModel, ImageComplexity>>>({});
  const currentComplexity = complexityByModel[model] ?? DEFAULT_IMAGE_COMPLEXITY;
  const [thinkingLevel, setThinkingLevel] = useState<'high' | 'minimal'>('high');
  const [transparentBackground, setTransparentBackground] = useState(false);

  const manifest = useMemo(() => MODELS[model], [model]);
  const aspectRatios = manifest.aspectRatios;
  const resolutions = manifest.resolutions;
  const safeArIndex = Math.min(arIndex, aspectRatios.length - 1);
  const safeResIndex = Math.min(resIndex, resolutions.length - 1);
  const currentAspectRatio = aspectRatios[safeArIndex];
  const currentResolution = resolutions[safeResIndex];

  const [advanced, setAdvanced] = useState({
    camera: '',
    angle: '',
    lighting: '',
    filter: '',
    style: ''
  });
  const [seed, setSeed] = useState<string>('');
  const [negativePrompt, setNegativePrompt] = useState<string>('');

  const screenSize = useScreenSize();

  const handleGenerate = async () => {
    if (!prompt.trim()) return;

    setPendingCount(prev => prev + 1);
    setError(null);

    const submittedPrompt = prompt;
    const submittedModel = model;
    const submittedAR = currentAspectRatio;
    const submittedRes = currentResolution;
    const submittedQuality = manifest.qualities ? currentQuality : undefined;
    const submittedComplexity = manifest.complexities ? currentComplexity : undefined;
    const submittedThinking = manifest.supportsThinkingLevel ? thinkingLevel : undefined;
    const submittedTransparency = manifest.supportsTransparency ? transparentBackground : undefined;
    const submittedLabel = manifest.label;

    const advancedHasValues = Object.values(advanced).some((v) => (typeof v === 'string' ? v.trim() : ''));
    const parsedSeed = seed.trim() === '' ? undefined : Number.parseInt(seed.trim(), 10);
    const safeSeed = Number.isFinite(parsedSeed) ? parsedSeed : undefined;

    try {
      const options: ImageOptions = {
        aspectRatio: submittedAR,
        imageSize: submittedRes,
        quality: submittedQuality,
        complexity: submittedComplexity,
        thinkingLevel: submittedThinking,
        transparentBackground: submittedTransparency,
        count: imageCount,
        mode,
        model: submittedModel,
        referenceImages,
        baseImage: baseImage || undefined,
        advanced: advancedHasValues ? advanced : undefined,
        seed: safeSeed,
        negativePrompt: negativePrompt.trim() || undefined,
      };

      const result = await generateImages(submittedPrompt, options);
      if (result.images.length > 0) {
        const now = Date.now();
        const submittedAdvanced = advancedHasValues ? { ...advanced } : undefined;
        const submittedNegative = negativePrompt.trim() || undefined;
        const newImages: GeneratedImage[] = result.images.map(src => ({
          src,
          prompt: submittedPrompt,
          model: submittedModel,
          modelLabel: submittedLabel,
          aspectRatio: submittedAR,
          resolution: submittedRes,
          quality: submittedQuality,
          complexity: submittedComplexity,
          thinkingLevel: submittedThinking,
          transparentBackground: submittedTransparency,
          createdAt: now,
          seed: safeSeed,
          negativePrompt: submittedNegative,
          advanced: submittedAdvanced,
        }));
        setImages(prev => [...newImages, ...prev]);
        setBaseImage(null);
      } else {
        setError("No images were generated. Please try a different prompt.");
      }
    } catch (err: any) {
      const detail = err?.message || (typeof err === 'string' ? err : JSON.stringify(err));
      setError(`Failed to generate images: ${detail}`);
      console.error(err);
    } finally {
      setPendingCount(prev => prev - 1);
    }
  };

  const addReferenceImage = (base64: string) => {
    const cap = manifest.maxRefs || 14;
    if (referenceImages.length >= cap) return;
    setReferenceImages(prev => [...prev, base64]);
  };

  const removeReferenceImage = (index: number) => {
    setReferenceImages(prev => prev.filter((_, i) => i !== index));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    
    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (ev.target?.result) {
          addReferenceImage(ev.target.result as string);
        }
      };
      reader.readAsDataURL(file as File);
    });
  };

  const handleUrlUpload = async () => {
    const url = window.prompt("Enter image URL:");
    if (!url) return;
    
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (ev.target?.result) {
          addReferenceImage(ev.target.result as string);
        }
      };
      reader.readAsDataURL(blob as Blob);
    } catch (e) {
      alert("Failed to fetch image from URL. It might be a CORS issue.");
    }
  };

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const blob = items[i].getAsFile();
          if (blob) {
            const reader = new FileReader();
            reader.onload = (ev) => {
              if (ev.target?.result) {
                addReferenceImage(ev.target.result as string);
              }
            };
            reader.readAsDataURL(blob);
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [referenceImages]);

  const handleDownload = (img: GeneratedImage, index: number) => {
    const link = document.createElement('a');
    link.href = img.src;
    const safeSlug = img.model.replace(/[^a-z0-9]+/gi, '-');
    // Name the file after its real type: Nano Banana returns JPG, GPT Image WebP.
    const mime = /^data:image\/([a-z0-9]+)[;,]/i.exec(img.src)?.[1]?.toLowerCase();
    const ext = mime === 'jpeg' ? 'jpg' : mime || 'png';
    link.download = `${safeSlug}-${img.createdAt}-${index}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleSelectModel = (next: ReplicateModel) => {
    setModel(next);
    const m = MODELS[next];
    if (arIndex >= m.aspectRatios.length) setArIndex(0);
    if (resIndex >= m.resolutions.length) setResIndex(0);
    if (imageCount > m.maxBatch) setImageCount(m.maxBatch);
    if (m.maxBatch < 2 && mode === 'batch') setMode('normal');
    if (!m.supportsRefs) {
      setReferenceImages([]);
    } else if (referenceImages.length > m.maxRefs) {
      // New model has a lower ref cap: drop the overflow so the wire payload
      // matches what the UI shows (avoids silently truncating extra refs).
      setReferenceImages(prev => prev.slice(0, m.maxRefs));
    }
    if (!m.supportsBaseImage) setBaseImage(null);
  };

  const handleNext = () => {
    if (previewIdx === null || images.length === 0) return;
    setPreviewIdx((previewIdx + 1) % images.length);
    handleResetZoom();
  };

  const handlePrev = () => {
    if (previewIdx === null || images.length === 0) return;
    setPreviewIdx((previewIdx - 1 + images.length) % images.length);
    handleResetZoom();
  };

  const handleZoomIn = () => setZoomScale(prev => Math.min(prev + 0.5, 5));
  const handleZoomOut = () => {
    setZoomScale(prev => {
      const next = Math.max(prev - 0.5, 1);
      if (next === 1) setZoomOffset({ x: 0, y: 0 });
      return next;
    });
  };
  const handleResetZoom = () => {
    setZoomScale(1);
    setZoomOffset({ x: 0, y: 0 });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoomScale > 1) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - zoomOffset.x, y: e.clientY - zoomOffset.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging && zoomScale > 1) {
      setZoomOffset({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y
      });
    }
  };

  const handleMouseUp = () => setIsDragging(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (previewIdx === null) return;
      if (e.key === 'ArrowRight') handleNext();
      if (e.key === 'ArrowLeft') handlePrev();
      if (e.key === 'Escape') setPreviewIdx(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewIdx, images.length]);

  return (
    <div className="min-h-screen bg-[#F5F5DC] text-neutral-900 font-sans selection:bg-yellow-200 relative overflow-hidden">
      {/* Background Pixel Trail */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <PixelTrail
          pixelSize={screenSize.lessThan('md') ? 48 : 80}
          fadeDuration={0}
          delay={1200}
          pixelClassName="rounded-full bg-[#ffa04f]"
        />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto px-4 py-12 md:py-16">
        
        {/* Header */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-10"
        >
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-3xl bg-[#4CAF50] text-white mb-6 shadow-lg rotate-3">
            <Sparkles className="w-8 h-8" />
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4 text-[#5D4037]">
            <TextScramble duration={1.2} speed={0.03}>
              Orugas Design Studio
            </TextScramble>
          </h1>
          <p className="text-[#795548] text-lg max-w-md mx-auto">
            Professional image generation · all models via Replicate
          </p>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Controls Sidebar */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white rounded-[2rem] shadow-md border border-[#D7CCC8] overflow-hidden">
              <div className="flex border-b border-[#EFEBE9]">
                <button
                  onClick={() => setActiveTab('basic')}
                  className={`flex-1 py-4 text-sm font-bold flex items-center justify-center gap-2 transition-colors ${activeTab === 'basic' ? 'bg-[#4CAF50] text-white' : 'text-[#8D6E63] hover:bg-[#FDF5E6]'}`}
                >
                  <Sliders className="w-4 h-4" />
                  Basic
                </button>
                <button
                  onClick={() => setActiveTab('advanced')}
                  className={`flex-1 py-4 text-sm font-bold flex items-center justify-center gap-2 transition-colors ${activeTab === 'advanced' ? 'bg-[#4CAF50] text-white' : 'text-[#8D6E63] hover:bg-[#FDF5E6]'}`}
                >
                  <Settings2 className="w-4 h-4" />
                  Advanced
                </button>
              </div>

              <div className="p-6 space-y-8">
                {activeTab === 'basic' ? (
                  <>
                    {/* Model Dropdown */}
                    <div className="space-y-3">
                      <label className="text-xs font-black text-[#8D6E63] uppercase tracking-widest flex items-center gap-2">
                        <Cpu className="w-3 h-3" /> Model
                      </label>
                      <div className="relative">
                        <select
                          value={model}
                          onChange={(e) => handleSelectModel(e.target.value as ReplicateModel)}
                          className="w-full appearance-none bg-white border-2 border-[#EFEBE9] rounded-xl py-3 pl-4 pr-10 text-sm font-bold text-[#5D4037] focus:border-[#FBC02D] focus:bg-[#FFF9C4] focus:outline-none transition-all cursor-pointer"
                        >
                          {MODEL_LIST.map(m => (
                            <option key={m.slug} value={m.slug}>{m.label}</option>
                          ))}
                        </select>
                        <ChevronRight className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 rotate-90 text-[#8D6E63] pointer-events-none" />
                      </div>
                      <p className="text-[10px] text-[#8D6E63] leading-relaxed">{manifest.description}</p>
                      <p className="text-[10px] text-[#8D6E63]/70 font-mono">{manifest.slug}</p>
                    </div>

                    {/* Batch Size — only when model supports >1 */}
                    {manifest.maxBatch > 1 && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        className="space-y-4 overflow-hidden"
                      >
                        <div className="flex justify-between items-center">
                          <label className="text-xs font-black text-[#8D6E63] uppercase tracking-widest flex items-center gap-2">
                            <Layout className="w-3 h-3" />
                            Batch Size: {imageCount} <span className="opacity-50">/ {manifest.maxBatch}</span>
                          </label>
                        </div>
                        <input
                          type="range" min="1" max={manifest.maxBatch} step="1"
                          value={Math.min(imageCount, manifest.maxBatch)}
                          onChange={(e) => setImageCount(parseInt(e.target.value))}
                          className="w-full h-2 bg-[#EFEBE9] rounded-lg appearance-none cursor-pointer accent-[#4CAF50]"
                        />
                      </motion.div>
                    )}

                    {/* Aspect Ratio Slider — dynamic per model */}
                    <div className="space-y-4">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-black text-[#8D6E63] uppercase tracking-widest flex items-center gap-2">
                          <Maximize className="w-3 h-3" />
                          AR: {currentAspectRatio}
                        </label>
                        <span className="text-[10px] text-[#8D6E63]/70">{aspectRatios.length} options</span>
                      </div>
                      {aspectRatios.length > 1 ? (
                        <input
                          type="range" min="0" max={aspectRatios.length - 1} step="1"
                          value={safeArIndex}
                          onChange={(e) => setArIndex(parseInt(e.target.value))}
                          className="w-full h-2 bg-[#EFEBE9] rounded-lg appearance-none cursor-pointer accent-[#4CAF50]"
                        />
                      ) : (
                        <p className="text-[11px] text-[#8D6E63] italic">Locked: {currentAspectRatio}</p>
                      )}
                    </div>

                    {/* Resolution Slider — dynamic per model */}
                    <div className="space-y-4">
                      <div className="flex justify-between items-center">
                        <label className="text-xs font-black text-[#8D6E63] uppercase tracking-widest flex items-center gap-2">
                          <Zap className="w-3 h-3" />
                          Res: {currentResolution}
                        </label>
                      </div>
                      {resolutions.length > 1 ? (
                        <input
                          type="range" min="0" max={resolutions.length - 1} step="1"
                          value={safeResIndex}
                          onChange={(e) => setResIndex(parseInt(e.target.value))}
                          className="w-full h-2 bg-[#EFEBE9] rounded-lg appearance-none cursor-pointer accent-[#4CAF50]"
                        />
                      ) : (
                        <p className="text-[11px] text-[#8D6E63] italic">Locked: {currentResolution}</p>
                      )}
                    </div>

                    {manifest.supportsThinkingLevel && (
                      <div className="space-y-3">
                        <Label htmlFor="image-thinking" className="text-sm font-bold text-[#8D6E63]">
                          Thinking level
                        </Label>
                        <select
                          id="image-thinking"
                          value={thinkingLevel}
                          onChange={(e) => setThinkingLevel(e.target.value as 'high' | 'minimal')}
                          className="w-full bg-[#FDF5E6] border-2 border-[#D7CCC8] rounded-xl p-3 text-sm font-bold text-[#5D4037] outline-none focus:border-[#4CAF50]"
                        >
                          <option value="high">High</option>
                          <option value="minimal">Minimal (faster)</option>
                        </select>
                      </div>
                    )}

                    {manifest.supportsTransparency && (
                      <label className="flex items-center gap-3 text-sm font-bold text-[#5D4037] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={transparentBackground}
                          onChange={(e) => setTransparentBackground(e.target.checked)}
                          className="h-5 w-5 accent-[#4CAF50]"
                        />
                        Transparent background (PNG)
                      </label>
                    )}

                    {manifest.qualities && (
                      <div className="space-y-3">
                        <Label htmlFor="image-quality" className="text-xs font-black text-[#8D6E63] uppercase tracking-widest">
                          Quality
                        </Label>
                        <select
                          id="image-quality"
                          value={currentQuality}
                          onChange={(e) => setQualityByModel(prev => ({ ...prev, [model]: e.target.value as ImageQuality }))}
                          className="w-full bg-[#FDF5E6] border-2 border-[#D7CCC8] rounded-xl p-3 text-sm font-bold text-[#5D4037] outline-none focus:border-[#4CAF50]"
                        >
                          {manifest.qualities.map(quality => (
                            <option key={quality} value={quality}>
                              {quality === 'xhigh' ? 'XHigh' : quality.charAt(0).toUpperCase() + quality.slice(1)}
                            </option>
                          ))}
                        </select>
                        <p className="text-[11px] text-[#8D6E63]">Higher quality uses more compute and can cost more.</p>
                      </div>
                    )}

                    {manifest.complexities && (
                      <div className="space-y-3">
                        <Label htmlFor="image-complexity" className="text-xs font-black text-[#8D6E63] uppercase tracking-widest">
                          Complexity
                        </Label>
                        <select
                          id="image-complexity"
                          value={currentComplexity}
                          onChange={(e) => setComplexityByModel(prev => ({ ...prev, [model]: e.target.value as ImageComplexity }))}
                          className="w-full bg-[#FDF5E6] border-2 border-[#D7CCC8] rounded-xl p-3 text-sm font-bold text-[#5D4037] outline-none focus:border-[#4CAF50]"
                        >
                          {manifest.complexities.map(complexity => (
                            <option key={complexity} value={complexity}>
                              {complexity.charAt(0).toUpperCase() + complexity.slice(1)}
                            </option>
                          ))}
                        </select>
                        <p className="text-[11px] text-[#8D6E63]">How much the model plans before it renders. High suits dense text and complex layouts; Medium and Low suit focused edits. Same price.</p>
                      </div>
                    )}

                    {/* Mode — only when batching is meaningful */}
                    {manifest.maxBatch > 1 && (
                    <div className="space-y-4">
                      <label className="text-xs font-black text-[#8D6E63] uppercase tracking-widest">Generation Mode</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => setMode('normal')}
                          className={`py-3 rounded-xl text-sm font-bold border-2 transition-all ${mode === 'normal' ? 'bg-[#FFF9C4] border-[#FBC02D] text-[#F57F17]' : 'bg-white border-[#EFEBE9] text-[#8D6E63]'}`}
                        >
                          Normal
                        </button>
                        <button
                          onClick={() => {
                            setMode('batch');
                            if (imageCount < 2) setImageCount(Math.min(4, manifest.maxBatch));
                          }}
                          className={`py-3 rounded-xl text-sm font-bold border-2 transition-all flex flex-col items-center justify-center gap-1 ${mode === 'batch' ? 'bg-[#FFF9C4] border-[#FBC02D] text-[#F57F17]' : 'bg-white border-[#EFEBE9] text-[#8D6E63]'}`}
                        >
                          <span>Batch</span>
                          <span className="text-[10px] opacity-70 font-medium">50% OFF</span>
                        </button>
                      </div>
                    </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-6">
                    <p className="text-[10px] text-[#8D6E63] leading-relaxed bg-[#FDF5E6] border border-[#D7CCC8] rounded-xl px-3 py-2">
                      <strong>Tip:</strong> Advanced fields are appended to your prompt as technical details. Click a chip to fill, or type your own.
                    </p>

                    <AdvancedField
                      icon={<Camera className="w-3 h-3" />}
                      id="camera" label="Camera"
                      placeholder="e.g. Leica M11, GoPro, RED Komodo"
                      value={advanced.camera}
                      onChange={(v) => setAdvanced({ ...advanced, camera: v })}
                      chips={['Leica M11', 'Sony A7 IV', 'Canon EOS R5', 'iPhone 15 Pro', 'GoPro Hero 12', 'Hasselblad X2D']}
                    />

                    <AdvancedField
                      icon={<Maximize className="w-3 h-3" />}
                      id="angle" label="Angle"
                      placeholder="e.g. Low angle, Bird's eye"
                      value={advanced.angle}
                      onChange={(v) => setAdvanced({ ...advanced, angle: v })}
                      chips={['Low angle', "Bird's eye", 'Worm\'s eye', 'Dutch angle', 'Over-the-shoulder', 'Top-down', 'Eye level']}
                    />

                    <AdvancedField
                      icon={<Sun className="w-3 h-3" />}
                      id="lighting" label="Lighting"
                      placeholder="e.g. Cinematic, Golden hour"
                      value={advanced.lighting}
                      onChange={(v) => setAdvanced({ ...advanced, lighting: v })}
                      chips={['Golden hour', 'Cinematic', 'Soft natural', 'Neon', 'Studio strobe', 'Backlit', 'Moody chiaroscuro', 'Overcast']}
                    />

                    <AdvancedField
                      icon={<Palette className="w-3 h-3" />}
                      id="filter" label="Filter / Mood"
                      placeholder="e.g. Vintage, Cyberpunk"
                      value={advanced.filter}
                      onChange={(v) => setAdvanced({ ...advanced, filter: v })}
                      chips={['Vintage 35mm', 'Cyberpunk', 'Pastel', 'Noir B&W', 'Polaroid', 'Sepia', 'Teal & orange', 'High contrast']}
                    />

                    <AdvancedField
                      icon={<Brush className="w-3 h-3" />}
                      id="style" label="Style"
                      placeholder="e.g. Oil painting, 3D Render"
                      value={advanced.style}
                      onChange={(v) => setAdvanced({ ...advanced, style: v })}
                      chips={['Photorealistic', 'Oil painting', 'Watercolor', '3D render', 'Anime', 'Studio Ghibli', 'Pixel art', 'Line art', 'Concept art']}
                    />

                    {/* Seed */}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center">
                        <Label htmlFor="seed" className="text-[10px] font-black text-[#8D6E63] uppercase flex items-center gap-1">
                          <Sparkles className="w-3 h-3" /> Seed
                        </Label>
                        <div className="flex gap-2">
                          <button
                            onClick={() => setSeed(String(Math.floor(Math.random() * 2_147_483_647)))}
                            disabled={!manifest.supportsSeed}
                            className="text-[10px] font-bold text-[#4CAF50] hover:underline disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            🎲 Random
                          </button>
                          {seed && (
                            <button
                              onClick={() => setSeed('')}
                              className="text-[10px] font-bold text-[#8D6E63] hover:underline"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                      <Input
                        id="seed"
                        type="number"
                        placeholder={manifest.supportsSeed ? 'Empty = random per call' : 'Not supported by this model'}
                        value={seed}
                        disabled={!manifest.supportsSeed}
                        onChange={(e) => setSeed(e.target.value)}
                        className="w-full bg-[#FDF5E6] border-[#D7CCC8] rounded-xl p-3 text-sm outline-none focus-visible:ring-[#4CAF50] focus-visible:ring-offset-0 disabled:opacity-40 disabled:cursor-not-allowed"
                      />
                      <p className="text-[10px] text-[#8D6E63]/70">Same seed + same prompt = reproducible image.</p>
                    </div>

                    {/* Negative Prompt — only when supported */}
                    {manifest.supportsNegativePrompt && (
                      <div className="space-y-2">
                        <Label htmlFor="negative" className="text-[10px] font-black text-[#8D6E63] uppercase flex items-center gap-1">
                          <X className="w-3 h-3" /> Negative Prompt
                        </Label>
                        <Textarea
                          id="negative"
                          placeholder="What to avoid: e.g. blurry, lowres, watermark, extra fingers"
                          value={negativePrompt}
                          onChange={(e) => setNegativePrompt(e.target.value)}
                          className="w-full min-h-[80px] bg-[#FDF5E6] border-[#D7CCC8] rounded-xl p-3 text-sm outline-none focus-visible:ring-[#4CAF50] focus-visible:ring-offset-0 resize-none"
                        />
                      </div>
                    )}

                    <button
                      onClick={() => {
                        setAdvanced({ camera: '', angle: '', lighting: '', filter: '', style: '' });
                        setSeed('');
                        setNegativePrompt('');
                      }}
                      className="w-full py-2 px-4 rounded-xl text-[11px] font-bold bg-white text-[#8D6E63] border border-[#D7CCC8] hover:bg-[#FDF5E6] transition-all flex items-center justify-center gap-2"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset Advanced
                    </button>

                    <button
                      onClick={() => {
                        setImages([]);
                        setError(null);
                      }}
                      className="w-full py-3 px-4 rounded-xl text-xs font-bold bg-red-50 text-red-600 border-2 border-red-100 hover:bg-red-100 transition-all flex items-center justify-center gap-2"
                    >
                      <X className="w-4 h-4" />
                      Clear Gallery
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Main Content Area */}
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-white rounded-[2.5rem] shadow-md border border-[#D7CCC8] p-6 space-y-6">
              
              {/* Base Image for Editing */}
              {baseImage && (
                <motion.div 
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-yellow-50 border-2 border-yellow-200 rounded-3xl p-4 flex items-center gap-4"
                >
                  <div className="relative">
                    <img src={baseImage} className="w-16 h-16 object-cover rounded-xl border border-yellow-300" />
                    <button 
                      onClick={() => setBaseImage(null)}
                      className="absolute -top-2 -right-2 bg-red-500 text-white p-1 rounded-full shadow-lg"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                  <div>
                    <p className="text-xs font-black text-yellow-700 uppercase tracking-widest">Editing Mode</p>
                    <p className="text-[10px] text-yellow-600">The prompt below will be used to modify this image.</p>
                  </div>
                </motion.div>
              )}

              {/* Reference Images Section */}
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <h2 className="text-xs font-black text-[#8D6E63] uppercase tracking-widest flex items-center gap-2">
                    <ImageIcon className="w-4 h-4" /> Reference Images ({referenceImages.length}/{manifest.supportsRefs ? manifest.maxRefs : 0})
                  </h2>
                  <div className="flex gap-2">
                    <button 
                      onClick={handleUrlUpload}
                      className="p-2 bg-[#FDF5E6] border border-[#D7CCC8] rounded-xl hover:bg-[#EFEBE9] transition-colors"
                      title="Add from URL"
                    >
                      <LinkIcon className="w-4 h-4 text-[#8D6E63]" />
                    </button>
                    <label className="p-2 bg-[#FDF5E6] border border-[#D7CCC8] rounded-xl hover:bg-[#EFEBE9] transition-colors cursor-pointer" title="Upload from computer">
                      <Upload className="w-4 h-4 text-[#8D6E63]" />
                      <input type="file" className="hidden" accept="image/*" multiple onChange={handleFileUpload} />
                    </label>
                  </div>
                </div>

                <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide min-h-[100px]">
                  {referenceImages.length === 0 && (
                    <div className="flex-1 border-2 border-dashed border-[#D7CCC8] rounded-2xl p-6 flex flex-col items-center justify-center text-[#8D6E63] opacity-60">
                      <Clipboard className="w-6 h-6 mb-2" />
                      <p className="text-[10px] font-bold">Paste (Ctrl+V) or Upload</p>
                    </div>
                  )}
                  {referenceImages.map((img, idx) => (
                    <div key={idx} className="relative flex-shrink-0 group">
                      <img 
                        src={img} 
                        alt={`Ref ${idx}`} 
                        className="w-20 h-20 object-cover rounded-2xl border-2 border-[#D7CCC8] group-hover:border-[#4CAF50] transition-all"
                      />
                      <button 
                        onClick={() => removeReferenceImage(idx)}
                        className="absolute -top-2 -right-2 bg-[#FF5252] text-white p-1 rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {referenceImages.length > 0 && manifest.supportsRefs && referenceImages.length < manifest.maxRefs && (
                    <label className="w-20 h-20 flex-shrink-0 border-2 border-dashed border-[#D7CCC8] rounded-2xl flex items-center justify-center text-[#8D6E63] hover:border-[#4CAF50] hover:text-[#4CAF50] transition-all cursor-pointer">
                      <Plus className="w-5 h-5" />
                      <input type="file" className="hidden" accept="image/*" multiple onChange={handleFileUpload} />
                    </label>
                  )}
                </div>
              </div>

              <div className="h-px bg-[#EFEBE9]" />

              <div className="relative space-y-2">
                <Label htmlFor="prompt" className="text-xs font-black text-[#8D6E63] uppercase tracking-widest">Prompt</Label>
                <Textarea
                  id="prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe your vision..."
                  aria-invalid={prompt.length > 0 && prompt.length < 10}
                  className="w-full min-h-[160px] p-4 text-xl bg-transparent border-none outline-none resize-none placeholder:text-[#D7CCC8] text-[#5D4037] focus-visible:ring-0 focus-visible:ring-offset-0"
                />
                {prompt.length > 0 && prompt.length < 10 ? (
                  <p className="text-xs text-red-500 font-bold" role="alert">
                    Prompt must be at least 10 characters.
                  </p>
                ) : (
                  prompt.length >= 10 && (
                    <p className="text-xs text-teal-600 font-bold">
                      Looks good!
                    </p>
                  )
                )}
                <div className="flex justify-end items-center mt-4">
                  <button
                    onClick={handleGenerate}
                    disabled={!prompt.trim()}
                    className="flex items-center gap-3 bg-[#4CAF50] hover:bg-[#43A047] disabled:bg-[#C8E6C9] disabled:text-[#81C784] text-white px-8 py-4 rounded-2xl font-bold shadow-lg shadow-[#4CAF50]/20 transition-all active:scale-95"
                  >
                    {pendingCount > 0 ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Creating ({pendingCount})...
                      </>
                    ) : (
                      <>
                        {mode === 'batch' ? `Generate Batch (${imageCount})` : 'Generate Image'}
                        <Sparkles className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {error && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-red-50 text-red-600 px-6 py-4 rounded-2xl text-sm font-bold border border-red-100"
              >
                {error}
              </motion.div>
            )}

            {/* Results Grid */}
            <div className={`grid gap-4 ${images.length + pendingCount > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
              <AnimatePresence mode="popLayout">
                {Array.from({ length: pendingCount }).map((_, i) => (
                  <motion.div
                    key={`pending-${i}`}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="h-[300px] bg-white rounded-[2rem] border-2 border-dashed border-[#D7CCC8] flex flex-col items-center justify-center overflow-hidden"
                  >
                    <div className="w-12 h-12 border-4 border-[#EFEBE9] border-t-[#4CAF50] rounded-full animate-spin mb-4" />
                    <p className="text-[#8D6E63] text-xs font-bold animate-pulse">Brewing...</p>
                  </motion.div>
                ))}

                {images.length > 0 ? (
                  images.map((img, idx) => (
                    <motion.div
                      key={`${img.createdAt}-${idx}`}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: idx * 0.1 }}
                      className="relative group bg-white rounded-[2rem] overflow-hidden shadow-sm border border-[#D7CCC8] cursor-zoom-in"
                      onClick={() => setPreviewIdx(idx)}
                    >
                      <img
                        src={img.src}
                        alt={img.prompt.slice(0, 80)}
                        className="w-full h-auto object-cover aspect-square"
                      />
                      <div className="absolute top-2 left-2 bg-black/60 backdrop-blur-md text-white text-[9px] px-2 py-1 rounded-full font-bold uppercase tracking-wide">
                        {img.modelLabel}
                      </div>
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                        <div className="bg-white text-neutral-900 p-4 rounded-2xl shadow-xl hover:scale-110 transition-transform">
                          <Maximize className="w-6 h-6" />
                        </div>
                      </div>
                    </motion.div>
                  ))
                ) : pendingCount === 0 && (
                  <div className="col-span-full h-[400px] bg-white rounded-[2.5rem] border-2 border-dashed border-[#D7CCC8] flex flex-col items-center justify-center text-center p-12">
                    <div className="w-20 h-20 bg-[#FDF5E6] rounded-3xl flex items-center justify-center mb-6">
                      <ImageIcon className="w-10 h-10 text-[#D7CCC8]" />
                    </div>
                    <h3 className="text-xl font-bold text-[#5D4037] mb-2">Ready to create?</h3>
                    <p className="text-[#8D6E63]">Enter a prompt and adjust the settings to start generating.</p>
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Gallery Overlay */}
      <AnimatePresence>
        {previewIdx !== null && images[previewIdx] && (() => {
          const current = images[previewIdx];
          return (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 md:p-8"
            onClick={() => {
              setPreviewIdx(null);
              handleResetZoom();
            }}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-[92vw] h-[88vh] flex flex-col lg:flex-row bg-white rounded-[3rem] overflow-hidden shadow-2xl border border-white/20"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Image Viewport */}
              <div
                className={`relative flex-1 bg-neutral-50 flex items-center justify-center overflow-hidden group/gallery ${zoomScale > 1 ? 'cursor-move' : 'cursor-default'}`}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
              >
                <motion.img
                  src={current.src}
                  alt={current.prompt.slice(0, 80)}
                  animate={{
                    scale: zoomScale,
                    x: zoomOffset.x,
                    y: zoomOffset.y
                  }}
                  transition={isDragging ? { type: 'just' } : { type: 'spring', stiffness: 300, damping: 30 }}
                  className="max-w-full max-h-full object-contain p-4 select-none pointer-events-none"
                />

                {/* Navigation Controls */}
                <button
                  onClick={(e) => { e.stopPropagation(); handlePrev(); }}
                  className="absolute left-6 p-5 bg-white/10 hover:bg-white/30 backdrop-blur-xl rounded-full text-white transition-all border border-white/20 opacity-0 group-hover/gallery:opacity-100 z-10"
                >
                  <ChevronLeft className="w-10 h-10" />
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); handleNext(); }}
                  className="absolute right-6 p-5 bg-white/10 hover:bg-white/30 backdrop-blur-xl rounded-full text-white transition-all border border-white/20 opacity-0 group-hover/gallery:opacity-100 z-10"
                >
                  <ChevronRight className="w-10 h-10" />
                </button>

                {/* Zoom Controls */}
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 p-2 bg-black/40 backdrop-blur-xl rounded-2xl border border-white/10 z-20 opacity-0 group-hover/gallery:opacity-100 transition-opacity">
                  <button onClick={handleZoomOut} className="p-2 hover:bg-white/20 rounded-xl text-white transition-colors">
                    <ZoomOut className="w-5 h-5" />
                  </button>
                  <span className="text-white text-xs font-bold min-w-[3rem] text-center">
                    {Math.round(zoomScale * 100)}%
                  </span>
                  <button onClick={handleZoomIn} className="p-2 hover:bg-white/20 rounded-xl text-white transition-colors">
                    <ZoomIn className="w-5 h-5" />
                  </button>
                  <div className="w-px h-4 bg-white/20 mx-1" />
                  <button onClick={handleResetZoom} className="p-2 hover:bg-white/20 rounded-xl text-white transition-colors">
                    <RotateCcw className="w-5 h-5" />
                  </button>
                </div>

                {/* Close Button */}
                <button
                  onClick={() => {
                    setPreviewIdx(null);
                    handleResetZoom();
                  }}
                  className="absolute top-6 right-6 p-3 bg-black/20 hover:bg-black/40 backdrop-blur-xl rounded-full text-white transition-all border border-white/10 z-20"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              {/* Side Info Panel */}
              <aside className="w-full lg:w-[380px] flex-shrink-0 bg-[#FDF5E6] border-t lg:border-t-0 lg:border-l border-[#D7CCC8] flex flex-col">
                <header className="px-6 py-5 border-b border-[#EFEBE9]">
                  <p className="text-[10px] font-black text-[#8D6E63] uppercase tracking-widest mb-1">Image #{previewIdx + 1} of {images.length}</p>
                  <h3 className="text-lg font-bold text-[#5D4037]">{current.modelLabel}</h3>
                  <p className="text-[10px] font-mono text-[#8D6E63]/70 mt-1">{current.model}</p>
                </header>

                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
                  <div>
                    <p className="text-[10px] font-black text-[#8D6E63] uppercase tracking-widest mb-2 flex items-center gap-2">
                      <Sparkles className="w-3 h-3" /> Prompt
                    </p>
                    <p className="text-sm text-[#5D4037] leading-relaxed whitespace-pre-wrap break-words bg-white border border-[#EFEBE9] rounded-2xl p-4">
                      {current.prompt}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-white border border-[#EFEBE9] rounded-xl px-3 py-2">
                      <p className="text-[9px] font-black text-[#8D6E63] uppercase tracking-widest mb-0.5">Aspect Ratio</p>
                      <p className="text-sm font-bold text-[#5D4037]">{current.aspectRatio}</p>
                    </div>
                    <div className="bg-white border border-[#EFEBE9] rounded-xl px-3 py-2">
                      <p className="text-[9px] font-black text-[#8D6E63] uppercase tracking-widest mb-0.5">Resolution</p>
                      <p className="text-sm font-bold text-[#5D4037]">{current.resolution}</p>
                    </div>
                  </div>

                  {(current.quality || current.complexity) && (
                    <div className={`grid gap-3 ${current.quality && current.complexity ? 'grid-cols-2' : 'grid-cols-1'}`}>
                      {current.quality && (
                        <div className="bg-white border border-[#EFEBE9] rounded-xl px-3 py-2">
                          <p className="text-[9px] font-black text-[#8D6E63] uppercase tracking-widest mb-0.5">Quality</p>
                          <p className="text-sm font-bold text-[#5D4037] uppercase">{current.quality}</p>
                        </div>
                      )}
                      {current.complexity && (
                        <div className="bg-white border border-[#EFEBE9] rounded-xl px-3 py-2">
                          <p className="text-[9px] font-black text-[#8D6E63] uppercase tracking-widest mb-0.5">Complexity</p>
                          <p className="text-sm font-bold text-[#5D4037] uppercase">{current.complexity}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {current.thinkingLevel && (
                    <div className="bg-white border border-[#EFEBE9] rounded-xl px-3 py-2 text-sm text-[#5D4037]">
                      <p>Thinking: {current.thinkingLevel}</p>
                      <p>Background: {current.transparentBackground ? 'Transparent (PNG)' : 'Opaque (JPG)'}</p>
                    </div>
                  )}

                  {current.advanced && Object.values(current.advanced).some(v => v) && (
                    <div>
                      <p className="text-[9px] font-black text-[#8D6E63] uppercase tracking-widest mb-2">Technical Details</p>
                      <div className="space-y-1.5 bg-white border border-[#EFEBE9] rounded-2xl p-3">
                        {current.advanced.camera && <div className="flex justify-between text-[11px]"><span className="text-[#8D6E63] font-bold">Camera</span><span className="text-[#5D4037] text-right">{current.advanced.camera}</span></div>}
                        {current.advanced.angle && <div className="flex justify-between text-[11px]"><span className="text-[#8D6E63] font-bold">Angle</span><span className="text-[#5D4037] text-right">{current.advanced.angle}</span></div>}
                        {current.advanced.lighting && <div className="flex justify-between text-[11px]"><span className="text-[#8D6E63] font-bold">Lighting</span><span className="text-[#5D4037] text-right">{current.advanced.lighting}</span></div>}
                        {current.advanced.filter && <div className="flex justify-between text-[11px]"><span className="text-[#8D6E63] font-bold">Filter</span><span className="text-[#5D4037] text-right">{current.advanced.filter}</span></div>}
                        {current.advanced.style && <div className="flex justify-between text-[11px]"><span className="text-[#8D6E63] font-bold">Style</span><span className="text-[#5D4037] text-right">{current.advanced.style}</span></div>}
                      </div>
                    </div>
                  )}

                  {typeof current.seed === 'number' && (
                    <div className="bg-white border border-[#EFEBE9] rounded-xl px-3 py-2 flex items-center justify-between">
                      <span className="text-[9px] font-black text-[#8D6E63] uppercase tracking-widest">Seed</span>
                      <button
                        onClick={() => { navigator.clipboard.writeText(String(current.seed)); }}
                        className="text-xs font-mono font-bold text-[#5D4037] hover:text-[#4CAF50]"
                        title="Copy seed"
                      >
                        {current.seed}
                      </button>
                    </div>
                  )}

                  {current.negativePrompt && (
                    <div>
                      <p className="text-[9px] font-black text-[#8D6E63] uppercase tracking-widest mb-1">Negative Prompt</p>
                      <p className="text-[11px] text-[#5D4037] bg-white border border-[#EFEBE9] rounded-xl p-3 whitespace-pre-wrap break-words">
                        {current.negativePrompt}
                      </p>
                    </div>
                  )}

                  <div>
                    <p className="text-[9px] font-black text-[#8D6E63] uppercase tracking-widest mb-1">Created</p>
                    <p className="text-xs text-[#5D4037]">{new Date(current.createdAt).toLocaleString()}</p>
                  </div>
                </div>

                <div className="px-6 py-5 border-t border-[#EFEBE9] grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      setBaseImage(current.src);
                      setPrompt("");
                      if (typeof current.seed === 'number') setSeed(String(current.seed));
                      if (current.negativePrompt) setNegativePrompt(current.negativePrompt);
                      if (current.advanced) setAdvanced({
                        camera: current.advanced.camera || '',
                        angle: current.advanced.angle || '',
                        lighting: current.advanced.lighting || '',
                        filter: current.advanced.filter || '',
                        style: current.advanced.style || '',
                      });
                      setPreviewIdx(null);
                    }}
                    className="bg-[#E3F2FD] text-[#1976D2] px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border border-[#90CAF9] hover:bg-[#BBDEFB] transition-all"
                  >
                    <Brush className="w-3 h-3" /> Edit
                  </button>
                  <button
                    onClick={() => addReferenceImage(current.src)}
                    disabled={referenceImages.length >= manifest.maxRefs || !manifest.supportsRefs}
                    className="bg-[#FFF9C4] text-[#F57F17] px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border border-[#FBC02D] hover:bg-[#FFF59D] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3 h-3" /> Ref
                  </button>
                  <button
                    onClick={() => handleDownload(current, previewIdx)}
                    className="bg-[#4CAF50] text-white px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#43A047] transition-all"
                  >
                    <Download className="w-3 h-3" /> Save
                  </button>
                  <button
                    onClick={() => navigator.clipboard.writeText(current.prompt)}
                    className="bg-white text-[#8D6E63] px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 border border-[#D7CCC8] hover:bg-[#EFEBE9] transition-all"
                  >
                    <Clipboard className="w-3 h-3" /> Copy Prompt
                  </button>
                </div>
              </aside>
            </motion.div>
          </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}

