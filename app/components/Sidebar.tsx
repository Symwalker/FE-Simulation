"use client";
import { Layers, Database, Cpu, Activity, BarChart3, ChevronRight } from 'lucide-react';

type ModelKey = "MM1" | "MMC" | "MG1-uniform" | "MG1-normal" | "GG1" | "MGC" | "GGC";

type SidebarProps = {
  model: ModelKey;
  onSelectModel: (model: ModelKey) => void;
};

export default function Sidebar({ model, onSelectModel }: SidebarProps) {
  return (
    <aside className="w-64 bg-[#0f172a] text-slate-300 h-screen fixed left-0 top-0 border-r border-slate-800/50 shadow-2xl flex flex-col">
      
      {/* Logo */}
      <div className="p-8 flex items-center gap-3">
        <div className="bg-indigo-600 p-2 rounded-xl shadow-lg">
          <Cpu className="text-white" size={24} />
        </div>
        <h1 className="text-xl font-black text-white">
          Simulate<span className="text-indigo-500">X</span>
        </h1>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-4 py-2 space-y-8">
        
        {/* Queue Models */}
        <div>
          <p className="text-[10px] uppercase text-slate-500 font-black px-4 mb-4 tracking-widest">
            Queueing Models
          </p>

          <ul className="space-y-1">

            <SidebarLink 
              icon={<Layers size={18} />} 
              label="M/M/1 Model" 
              active={model === "MM1"}
              onClick={() => onSelectModel("MM1")}
            />

            <SidebarLink 
              icon={<Database size={18} />} 
              label="M/M/c Model" 
              active={model === "MMC"}
              onClick={() => onSelectModel("MMC")}
            />

           
            <SidebarLink 
              icon={<Activity size={18} />} 
              label="M/G/1 Model (uniform)" 
              active={model === "MG1-uniform"}
              onClick={() => onSelectModel("MG1-uniform")}
            />
            <SidebarLink 
              icon={<Activity size={18} />} 
              label="M/G/1 Model (normal)" 
              active={model === "MG1-normal"}
              onClick={() => onSelectModel("MG1-normal")}
            />

            <SidebarLink 
              icon={<Activity size={18} />} 
              label="G/G/1 Model" 
              active={model === "GG1"}
              onClick={() => onSelectModel("GG1")}
            />

            {/* NEW MODELS 👇 */}

            <SidebarLink
              icon={<Layers size={18} />}
              label="M/G/c Model"
              active={model === "MGC"}
              onClick={() => onSelectModel("MGC")}
            />

          </ul>
        </div>

        {/* Analytics */}
        <div>
          <p className="text-[10px] uppercase text-slate-500 font-black px-4 mb-4 tracking-widest">
            Analytics
          </p>
          <ul>
            <SidebarLink 
              icon={<BarChart3 size={18} />} 
              label="Live Charts" 
              disabled 
            />
          </ul>
        </div>

      </nav>

      {/* Footer */}
      <div className="p-6 border-t border-slate-800 bg-[#1e293b]/30">
        <div className="flex items-center gap-3 bg-slate-800 p-3 rounded-xl">
          <div className="w-8 h-8 rounded-full bg-indigo-500 flex items-center justify-center text-white text-xs font-bold">
            U
          </div>
          <div>
            <p className="text-xs font-bold text-white">Uni Project</p>
            <p className="text-[10px] text-slate-500">v2.0 - Extended Models</p>
          </div>
        </div>
      </div>

    </aside>
  );
}

type SidebarLinkProps = {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
};

function SidebarLink({ icon, label, active = false, disabled = false, onClick }: SidebarLinkProps) {
  return (
    <li
      className={`
        group flex items-center justify-between px-4 py-3 rounded-xl transition-all
        ${active ? 'bg-indigo-600/10 text-indigo-400 border border-indigo-500/20' : 'hover:bg-slate-800 text-slate-400'}
        ${disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}
      `}
      onClick={!disabled ? onClick : undefined}
    >
      <div className="flex items-center gap-3">
        <span className={active ? 'text-indigo-400' : 'text-slate-500 group-hover:text-slate-300'}>
          {icon}
        </span>
        <span className="text-sm font-semibold">{label}</span>
      </div>

      {!disabled && (
        <ChevronRight size={14} className={active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} />
      )}

      {disabled && (
        <span className="text-[9px] bg-slate-800 px-1 rounded text-slate-500">SOON</span>
      )}
    </li>
  );
}