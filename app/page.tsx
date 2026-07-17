"use client";
import { useState } from 'react';
import Sidebar from '@/app/components/Sidebar';
import { Activity, Play, RefreshCcw, Clock, Zap, Layers } from 'lucide-react';

type ModelKey = "MM1" | "MMC" | "MG1-uniform" | "MG1-normal" | "GG1" | "MGC" | "GGC";
type InputType = "mean" | "rate";
type TimeUnit = "min" | "hour";
type BackendTimeUnit = 0 | 1;

type QueueInputs = {
  arrival: string;
  arrivalType: InputType;
  arrivalUnit: TimeUnit;
  service: string;
  serviceType: InputType;
  serviceUnit: TimeUnit;
  servers: string;
  arrivalVar: string;
  serviceVar: string;
  serviceMin: string;
  serviceMax: string;
  mm1Customers: string;
  mm1Seed: string;
};

type TimeFieldProps = {
  label: string;
  value: string;
  type: InputType;
  unit: TimeUnit;
  onValueChange: (value: string) => void;
  onTypeChange: (type: InputType) => void;
  onUnitChange: (unit: TimeUnit) => void;
};

type VarianceFieldProps = {
  label: string;
  value: string;
  unit: TimeUnit;
  onValueChange: (value: string) => void;
  onUnitChange: (unit: TimeUnit) => void;
};

type MM1SimulationRow = {
  customerNo: number;
  serverNumber: number;
  cumulativeProbability: number;
  cumulativeProbabilityLookup: number;
  minutesBetweenArrivals: number;
  interArrivalTime: number;
  arrivalTime: number;
  serviceTime: number;
  serviceStartTime: number;
  serviceEndTime: number;
  waitTime: number;
  turnaroundTime: number;
  responseTime: number;
  waited: boolean;
};

type MM1SimulationResult = {
  lambda: number;
  mu: number;
  rho: number;
  numberOfServers: number;
  averageInterArrivalTime: number;
  averageServiceTime: number;
  averageWaitTime: number;
  averageTurnaroundTime: number;
  averageResponseTime: number;
  probabilityOfWaiting: number;
  serverUtilization: number;
  totalSimulationTime: number;
  customers: MM1SimulationRow[];
};

const backendTimeUnitMap: Record<TimeUnit, BackendTimeUnit> = {
  min: 0,
  hour: 1,
};

const apiBaseUrl = "https://be-simulation-production.up.railway.app/api/Queue";
// production ready

// const apiBaseUrl = "http://localhost:5066/api/queue";

// Pre-recorded ("observed") dataset. Interarrival, arrival, and service are all given,
// so the observed-data run just computes Start/End/Wait/Turnaround/Response from these.
const observedData = [
  { customerNo: 1, interArrivalTime: 7.5, arrivalTime: 7.5, serviceTime: 5.5 },
  { customerNo: 2, interArrivalTime: 2.1, arrivalTime: 9.6, serviceTime: 8.2 },
  { customerNo: 3, interArrivalTime: 15.4, arrivalTime: 25, serviceTime: 4 },
  { customerNo: 4, interArrivalTime: 5.8, arrivalTime: 30.8, serviceTime: 12.5 },
  { customerNo: 5, interArrivalTime: 1.2, arrivalTime: 32, serviceTime: 15 },
  { customerNo: 6, interArrivalTime: 14.5, arrivalTime: 46.5, serviceTime: 6.2 },
  { customerNo: 7, interArrivalTime: 4.3, arrivalTime: 50.8, serviceTime: 9.8 },
  { customerNo: 8, interArrivalTime: 20.5, arrivalTime: 71.3, serviceTime: 3.5 },
  { customerNo: 9, interArrivalTime: 8.1, arrivalTime: 79.4, serviceTime: 7.5 },
  { customerNo: 10, interArrivalTime: 2.6, arrivalTime: 82, serviceTime: 11.2 },
  { customerNo: 11, interArrivalTime: 11.2, arrivalTime: 93.2, serviceTime: 5 },
  { customerNo: 12, interArrivalTime: 17.6, arrivalTime: 110.8, serviceTime: 4.2 },
  { customerNo: 13, interArrivalTime: 4.9, arrivalTime: 115.7, serviceTime: 14.8 },
  { customerNo: 14, interArrivalTime: 5.6, arrivalTime: 121.3, serviceTime: 10.5 },
  { customerNo: 15, interArrivalTime: 3.8, arrivalTime: 125.1, serviceTime: 6 },
  { customerNo: 16, interArrivalTime: 13.9, arrivalTime: 139, serviceTime: 4.8 },
  { customerNo: 17, interArrivalTime: 7.2, arrivalTime: 146.2, serviceTime: 11.5 },
  { customerNo: 18, interArrivalTime: 15.1, arrivalTime: 161.3, serviceTime: 8 },
  { customerNo: 19, interArrivalTime: 3.2, arrivalTime: 164.5, serviceTime: 13.5 },
  { customerNo: 20, interArrivalTime: 5.9, arrivalTime: 170.4, serviceTime: 5.2 },
];

// Models that return a per-customer simulation table rather than analytical formula results.
const isSimulationModel = (model: ModelKey) => model === "MM1" || model === "MMC" || model === "MG1-uniform";

export default function Home() {
  const [model, setModel] = useState<ModelKey>("MM1");
  const [inputs, setInputs] = useState<QueueInputs>({
    arrival: "",
    arrivalType: "rate" as InputType,
    arrivalUnit: "min" as TimeUnit,
    service: "",
    serviceType: "rate" as InputType,
    serviceUnit: "min" as TimeUnit,
    servers: "1",
    arrivalVar: "0",
    serviceVar: "0",
    serviceMin: "",
    serviceMax: "",
    mm1Customers: "8",
    mm1Seed: "42"
  });
  
  const [results, setResults] = useState<any>(null);
  const [simulationResults, setSimulationResults] = useState<MM1SimulationResult | null>(null);
  const [observedResults, setObservedResults] = useState<MM1SimulationResult | null>(null);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isObservedLoading, setIsObservedLoading] = useState(false);

  const normalizeTime = (val: string, type: InputType) => {
    const num = parseFloat(val);
    if (isNaN(num) || num <= 0) return null;
    return type === "rate" ? 1 / num : num;
  };

  // M/M/1 random has its own payload: λ and μ go to the backend exactly as typed (per minute)
  // and are used directly as the Poisson mean and in service = -μ·ln(R). No rate inversion,
  // no unit conversion — that is what the reference sheet does.
  const buildMM1RandomPayload = () => {
    const lambda = parseFloat(inputs.arrival);
    const mu = parseFloat(inputs.service);

    if (isNaN(lambda) || lambda <= 0) {
      throw new Error("Please enter a valid positive number for Arrival (λ).");
    }

    if (isNaN(mu) || mu <= 0) {
      throw new Error("Please enter a valid positive number for Service (μ).");
    }

    // No customer count: the backend stops once the Poisson cumulative probability reaches 0.9999.
    const seed = inputs.mm1Seed.trim() === "" ? null : parseInt(inputs.mm1Seed, 10);

    const payload: Record<string, number> = {
      Lambda: lambda,
      Mu: mu,
    };

    if (seed !== null && !isNaN(seed)) {
      payload.Seed = seed;
    }

    return payload;
  };

  // M/M/c random: same convention as M/M/1 random — λ and μ go to the backend exactly as typed
  // (per minute), no rate inversion, no unit conversion, no seed. Adds the server count. The
  // backend stops once the Poisson cumulative probability reaches 0.9999.
  const buildMMCRandomPayload = () => {
    const lambda = parseFloat(inputs.arrival);
    const mu = parseFloat(inputs.service);

    if (isNaN(lambda) || lambda <= 0) {
      throw new Error("Please enter a valid positive number for Arrival (λ).");
    }

    if (isNaN(mu) || mu <= 0) {
      throw new Error("Please enter a valid positive number for Service (μ).");
    }

    const serverCount = parseInt(inputs.servers, 10);
    if (isNaN(serverCount) || serverCount < 1) {
      throw new Error("Servers must be an integer greater than or equal to 1.");
    }

    return {
      Lambda: lambda,
      Mu: mu,
      NumberOfServers: serverCount,
    };
  };

  // M/G/1 (uniform) random: λ verbatim (per minute) as the Poisson mean, plus the uniform
  // service bounds Min (a) and Max (b) in minutes. No μ input, no seed, no unit conversion.
  const buildMG1UniformRandomPayload = () => {
    const lambda = parseFloat(inputs.arrival);
    const minValue = parseFloat(inputs.serviceMin);
    const maxValue = parseFloat(inputs.serviceMax);

    if (isNaN(lambda) || lambda <= 0) {
      throw new Error("Please enter a valid positive number for Arrival (λ).");
    }

    if (isNaN(minValue) || minValue < 0) {
      throw new Error("Please enter a valid Min service time (>= 0).");
    }

    if (isNaN(maxValue) || maxValue <= minValue) {
      throw new Error("Max service time must be greater than Min service time.");
    }

    return {
      Lambda: lambda,
      MinValue: minValue,
      MaxValue: maxValue,
    };
  };

  const buildPayload = () => {
    const arrivalTime = normalizeTime(inputs.arrival, inputs.arrivalType);
    const serviceTime = normalizeTime(inputs.service, inputs.serviceType);

    if (!arrivalTime) {
      throw new Error("Please enter a valid positive number for Arrival.");
    }

    // M/G/1 (uniform) derives its service time entirely from Min/Max, so it has no Service (μ) input.
    if (model !== "MG1-uniform" && !serviceTime) {
      throw new Error("Please enter a valid positive number for Service.");
    }

    const payload: Record<string, number> = {
      InterArrivalTime: arrivalTime,
      InterArrivalTimeUnit: backendTimeUnitMap[inputs.arrivalUnit],
      ServiceTimeUnit: backendTimeUnitMap[inputs.serviceUnit],
    };

    if (serviceTime) {
      payload.ServiceTime = serviceTime;
    }

    if (["MMC", "MGC", "GGC"].includes(model)) {
      const serverCount = parseInt(inputs.servers, 10);
      if (isNaN(serverCount) || serverCount < 1) {
        throw new Error("Servers must be an integer greater than or equal to 1.");
      }
      payload.NumberOfServers = serverCount;
    }

    if (["MG1-normal", "GG1", "MGC", "GGC"].includes(model)) {
      payload.ServiceVariance = parseFloat(inputs.serviceVar) || 0;
    }

    if (model === "MG1-uniform") {
      const minValue = parseFloat(inputs.serviceMin);
      const maxValue = parseFloat(inputs.serviceMax);

      if (isNaN(minValue) || isNaN(maxValue)) {
        throw new Error("Please enter both a Min Value and a Max Value.");
      }

      if (minValue < 0) {
        throw new Error("Min Value must be greater than or equal to 0.");
      }

      if (maxValue <= minValue) {
        throw new Error("Max Value must be greater than Min Value.");
      }

      payload.MinValue = minValue;
      payload.MaxValue = maxValue;
    }

    if (["GG1", "GGC"].includes(model)) {
      payload.ArrivalVariance = parseFloat(inputs.arrivalVar) || 0;
    }

    if (isSimulationModel(model)) {
      const customerCount = parseInt(inputs.mm1Customers, 10);
      const seed = inputs.mm1Seed.trim() === "" ? null : parseInt(inputs.mm1Seed, 10);

      if (isNaN(customerCount) || customerCount < 1) {
        throw new Error("Number of customers must be an integer greater than or equal to 1.");
      }

      payload.NumberOfCustomers = customerCount;

      if (seed !== null && !isNaN(seed)) {
        payload.Seed = seed;
      }
    }

    return payload;
  };

  const handleModelChange = (newModel: ModelKey) => {
    setModel(newModel);
    setResults(null);
    setSimulationResults(null);
    setObservedResults(null);
    setError("");
  };

  const runObservedSimulation = async () => {
    setIsObservedLoading(true);
    setError("");

    try {
      // M/M/1 and M/M/c each have their own observed endpoint: rows only, minutes, no Poisson
      // columns — sharing no code with the random run so the two can never break each other.
      const serverCount = Math.max(1, parseInt(inputs.servers, 10) || 1);

      let url: string;
      let body: Record<string, unknown>;

      if (model === "MM1") {
        url = `${apiBaseUrl}/mm1/observed`;
        body = { Rows: observedData };
      } else if (model === "MMC") {
        url = `${apiBaseUrl}/mmc/observed`;
        body = { Rows: observedData, NumberOfServers: serverCount };
      } else {
        url = `${apiBaseUrl}/observed/simulate`;
        body = {
          Rows: observedData,
          NumberOfServers: serverCount,
          // Observed data is always recorded in minutes, so ignore the unit toggle here.
          InterArrivalTimeUnit: 0, // Minutes
          ServiceTimeUnit: 0,      // Minutes
        };
      }

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || `Observed simulation failed (HTTP ${response.status})`);
      }

      const data = await response.json();
      setObservedResults(data);
      setResults(null);
      setSimulationResults(null);
    } catch (err: any) {
      setError(err.message);
      setObservedResults(null);
    } finally {
      setIsObservedLoading(false);
    }
  };

  const handleCalculate = async () => {
    setIsLoading(true);
    setError("");

    try {
      let url = `${apiBaseUrl}/${model.toLowerCase()}`;

      if (model === "MMC") url = `${apiBaseUrl}/mmc/random`;
      if (model === "MM1") url = `${apiBaseUrl}/mm1/random`;
      if (model === "MG1-uniform") url = `${apiBaseUrl}/mg1-uniform/random`;

      // M/M/1, M/M/c and M/G/1-uniform random use their inputs verbatim (λ per minute, no
      // inversion/conversion); every other model still uses the normalised payload.
      const bodyData =
        model === "MM1" ? buildMM1RandomPayload()
        : model === "MMC" ? buildMMCRandomPayload()
        : model === "MG1-uniform" ? buildMG1UniformRandomPayload()
        : buildPayload();

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyData),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || `Calculation failed (HTTP ${response.status})`);
      }

      const data = await response.json();
      if (isSimulationModel(model)) {
        setSimulationResults(data);
        setResults(null);
      } else {
        setResults(data);
        setSimulationResults(null);
      }

    } catch (err: any) {
      setError(err.message);
      setResults(null);
      setSimulationResults(null);
    } finally {
      setIsLoading(false);
    }
  };

  // UI Visibility Logic
  const hasServers = ["MMC", "MGC", "GGC"].includes(model);
  const hasServiceVar = ["MG1-normal", "GG1", "MGC", "GGC"].includes(model);
  const hasArrivalVar = ["GG1", "GGC"].includes(model);
  const isMG1Uniform = model === "MG1-uniform";
  const isMMC = model === "MMC";
  const isSimulation = isSimulationModel(model);
  const simulationLabel = isMMC ? "M/M/c" : isMG1Uniform ? "M/G/1 (uniform)" : "M/M/1";
  // G/G/1 is an analytical modeling-only model — no observed-data run there.
  const showObserved = model !== "GG1" && model !== "MG1-uniform";

  return (
    <div className="flex min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(99,102,241,0.12),_transparent_30%),linear-gradient(180deg,_#f8fafc_0%,_#eef2ff_100%)] text-slate-900">
      <Sidebar model={model} onSelectModel={handleModelChange} />
      
      <main className="ml-64 p-8 w-full max-w-7xl mx-auto">
        <header className="flex justify-between items-end mb-10 gap-6">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.35em] text-indigo-500 mb-3">Queueing Models</p>
            <h2 className="text-4xl font-extrabold tracking-tight text-slate-800">Queue Simulator</h2>
            <p className="text-slate-500 mt-2 text-lg">Cross-Unit Multi-Server Analytics</p>
          </div>
          
          <div className="flex flex-col items-end">
            <span className="text-[10px] font-black uppercase text-slate-400 mb-2 tracking-widest">Active Model</span>
            <select
              className="bg-white border-2 border-slate-200 py-3 px-5 rounded-2xl font-bold shadow-sm focus:border-indigo-500 outline-none transition-all"
              value={model}
              onChange={(e) => handleModelChange(e.target.value as ModelKey)}
            >
              <optgroup label="Poisson Arrival (M)">
                <option value="MM1">M/M/1</option>
                <option value="MMC">M/M/c</option>
                <option value="MG1-uniform">M/G/1 (uniform)</option>
                <option value="MG1-normal">M/G/1 (normal)</option>
                <option value="MGC">M/G/c</option>
              </optgroup>
              <optgroup label="General Arrival (G)">
                <option value="GG1">G/G/1</option>
              </optgroup>
            </select>
          </div>
        </header>

        <div className="bg-white p-8 rounded-[2.5rem] shadow-xl shadow-slate-200/60 mb-10 border border-slate-100">
          <div className="flex items-center gap-3 mb-8 text-indigo-600">
            <div className="p-2 bg-indigo-50 rounded-lg"><Activity size={20} /></div>
            <h3 className="font-bold uppercase text-sm tracking-widest">Simulation Inputs</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-10">
            <TimeField 
              label="Arrival (λ)"
              value={inputs.arrival}
              type={inputs.arrivalType}
              unit={inputs.arrivalUnit}
              onValueChange={(v) => setInputs({...inputs, arrival: v})}
              onTypeChange={(t) => setInputs({...inputs, arrivalType: t})}
              onUnitChange={(u) => setInputs({...inputs, arrivalUnit: u})}
            />

            {!isMG1Uniform && (
              <TimeField
                label="Service (μ)"
                value={inputs.service}
                type={inputs.serviceType}
                unit={inputs.serviceUnit}
                onValueChange={(v) => setInputs({...inputs, service: v})}
                onTypeChange={(t) => setInputs({...inputs, serviceType: t})}
                onUnitChange={(u) => setInputs({...inputs, serviceUnit: u})}
              />
            )}

            <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-50">
              {isSimulation && model !== "MM1" && model !== "MMC" && model !== "MG1-uniform" && (
                <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6 p-5 bg-slate-50 rounded-[1.75rem] border border-slate-100">
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-bold text-slate-500 uppercase">Number of Customers</label>
                    <input
                      type="number"
                      min={1}
                      className="p-4 bg-white rounded-2xl border-2 border-slate-100 focus:border-indigo-400 outline-none transition-all font-semibold"
                      value={inputs.mm1Customers}
                      onChange={(e) => setInputs({ ...inputs, mm1Customers: e.target.value })}
                    />
                  </div>

                  {/* <div className="flex flex-col gap-2">
                    <label className="text-xs font-bold text-slate-500 uppercase">Random Seed</label>
                    <input
                      type="number"
                      className="p-4 bg-white rounded-2xl border-2 border-slate-100 focus:border-indigo-400 outline-none transition-all font-semibold"
                      value={inputs.mm1Seed}
                      onChange={(e) => setInputs({ ...inputs, mm1Seed: e.target.value })}
                    />
                    <p className="text-[11px] text-slate-400">Optional, keeps the simulation reproducible.</p>
                  </div> */}
                </div>
              )}

              {hasServers && (
                <div className="flex flex-col gap-2 p-5 bg-slate-50 rounded-[1.75rem] border border-slate-100">
                  <label className="text-xs font-bold text-slate-500 uppercase flex items-center gap-2">
                    <Layers size={14}/> Number of Servers (c)
                  </label>
                  <input
                    type="number"
                    min={1}
                    className="p-4 bg-white rounded-2xl border-2 border-slate-100 focus:border-indigo-400 outline-none transition-all font-semibold"
                    value={inputs.servers}
                    onChange={(e) => setInputs({ ...inputs, servers: e.target.value })}
                  />
                </div>
              )}

              {isMG1Uniform && (
                <div className="md:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6 p-5 bg-slate-50 rounded-[1.75rem] border border-slate-100">
                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-bold text-slate-500 uppercase">Min Value (a)</label>
                    <input
                      type="number"
                      min={0}
                      className="p-4 bg-white rounded-2xl border-2 border-slate-100 focus:border-indigo-400 outline-none transition-all font-semibold"
                      placeholder="min value"
                      value={inputs.serviceMin}
                      onChange={(e) => setInputs({ ...inputs, serviceMin: e.target.value })}
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <label className="text-xs font-bold text-slate-500 uppercase">Max Value (b)</label>
                    <input
                      type="number"
                      min={0}
                      className="p-4 bg-white rounded-2xl border-2 border-slate-100 focus:border-indigo-400 outline-none transition-all font-semibold"
                      placeholder="max value"
                      value={inputs.serviceMax}
                      onChange={(e) => setInputs({ ...inputs, serviceMax: e.target.value })}
                    />
                  </div>

                  <p className="md:col-span-2 text-[11px] text-slate-400">
                    Service time is uniform on [a, b], so mean = (a + b) / 2 and variance = (b - a)² / 12.
                  </p>
                </div>
              )}

              {hasServiceVar && (
                <VarianceField
                  label="Service Var (σ²ₛ)"
                  value={inputs.serviceVar}
                  unit={inputs.serviceUnit}
                  onValueChange={(v) => setInputs({ ...inputs, serviceVar: v })}
                  onUnitChange={(u) => setInputs({ ...inputs, serviceUnit: u })}
                />
              )}

              {hasArrivalVar && (
                <VarianceField
                  label="Arrival Var (σ²ₐ)"
                  value={inputs.arrivalVar}
                  unit={inputs.arrivalUnit}
                  onValueChange={(v) => setInputs({ ...inputs, arrivalVar: v })}
                  onUnitChange={(u) => setInputs({ ...inputs, arrivalUnit: u })}
                />
              )}
            </div>

            <button
              onClick={handleCalculate}
              disabled={isLoading}
              className="md:col-span-2 bg-indigo-600 hover:bg-indigo-700 text-white py-5 rounded-[1.25rem] font-bold flex justify-center items-center gap-3 transition-all hover:shadow-lg hover:shadow-indigo-200 active:scale-[0.98] disabled:opacity-50"
            >
              {isLoading ? <RefreshCcw className="animate-spin" /> : <Play fill="currentColor" size={20} />}
              {isLoading ? "CALCULATING MODEL..." : isSimulation ? `RUN ${simulationLabel} SIMULATION` : "EXECUTE SIMULATION"}
            </button>

            {showObserved && (
              <button
                onClick={runObservedSimulation}
                disabled={isObservedLoading}
                className="md:col-span-2 bg-slate-800 hover:bg-slate-900 text-white py-5 rounded-[1.25rem] font-bold flex justify-center items-center gap-3 transition-all hover:shadow-lg hover:shadow-slate-200 active:scale-[0.98] disabled:opacity-50"
              >
                {isObservedLoading ? <RefreshCcw className="animate-spin" /> : <Play fill="currentColor" size={20} />}
                {isObservedLoading ? "RUNNING OBSERVED DATA..." : `RUN ${simulationLabel} OBSERVED DATA SIMULATION`}
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-5 rounded-2xl text-red-700 mb-8 flex items-center gap-3 animate-in fade-in slide-in-from-top-2">
            <span className="bg-red-500 text-white text-[10px] font-black px-2 py-0.5 rounded">ERROR</span>
            <p className="font-medium">{error}</p>
          </div>
        )}

        {isSimulation && simulationResults && (
          <div className="space-y-8 animate-in zoom-in-95 duration-500">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <ResultBox label="Arrival Rate (λ)" value={simulationResults.lambda.toFixed(4)} sub="/min" />
              <ResultBox label="Service Rate (μ)" value={simulationResults.mu.toFixed(4)} sub="/min" />
              <ResultBox label="System Utilization (ρ)" value={(simulationResults.rho * 100).toFixed(2)} sub="%" />
              <ResultBox label="Probability of Waiting" value={(simulationResults.probabilityOfWaiting * 100).toFixed(2)} sub="%" />
              <ResultBox label="Avg Interarrival" value={simulationResults.averageInterArrivalTime.toFixed(4)} sub="min" />
              <ResultBox label="Avg Service" value={simulationResults.averageServiceTime.toFixed(4)} sub="min" />
              <ResultBox label="Avg Wait" value={simulationResults.averageWaitTime.toFixed(4)} sub="min" />
              <ResultBox label="Avg Turnaround" value={simulationResults.averageTurnaroundTime.toFixed(4)} sub="min" />
              <ResultBox label="Avg Response" value={simulationResults.averageResponseTime.toFixed(4)} sub="min" />
              <ResultBox label="Server Utilization" value={(simulationResults.serverUtilization * 100).toFixed(2)} sub="%" />
              <ResultBox label="Customers" value={simulationResults.customers.length.toString()} />
              <ResultBox label="Total Time" value={simulationResults.totalSimulationTime.toFixed(4)} sub="min" />
            </div>

            <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6 overflow-x-auto">
              <div className="flex items-center justify-between gap-4 mb-5">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-800">{simulationLabel} Simulation Table</h3>
                  <p className="text-sm text-slate-500">Per-customer arrival, service, wait, turnaround, and response values.</p>
                </div>
              </div>

              <table className="min-w-[1400px] w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="text-left py-3 pr-4">Cust.</th>
                    {simulationResults.numberOfServers > 1 && <th className="text-left py-3 pr-4">Server</th>}
                    <th className="text-left py-3 pr-4">Cum. Probability</th>
                    <th className="text-left py-3 pr-4">Cum Prob Lookup</th>
                    <th className="text-left py-3 pr-4">No of Min b/w Arrivals</th>
                    <th className="text-left py-3 pr-4">Interarrival</th>
                    <th className="text-left py-3 pr-4">Arrival</th>
                    <th className="text-left py-3 pr-4">Service</th>
                    <th className="text-left py-3 pr-4">Start</th>
                    <th className="text-left py-3 pr-4">End</th>
                    <th className="text-left py-3 pr-4">Wait</th>
                    <th className="text-left py-3 pr-4">Turnaround</th>
                    <th className="text-left py-3 pr-4">Response</th>
                  </tr>
                </thead>
                <tbody>
                  {simulationResults.customers.map((row) => (
                    <tr key={row.customerNo} className="border-b border-slate-100 last:border-b-0">
                      <td className="py-3 pr-4 font-semibold text-slate-800">{row.customerNo}</td>
                      {simulationResults.numberOfServers > 1 && <td className="py-3 pr-4 font-semibold text-indigo-600">S{row.serverNumber}</td>}
                      <td className="py-3 pr-4">{row.cumulativeProbability.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.cumulativeProbabilityLookup.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.minutesBetweenArrivals}</td>
                      <td className="py-3 pr-4">{row.interArrivalTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.arrivalTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.serviceTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.serviceStartTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.serviceEndTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.waitTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.turnaroundTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.responseTime.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6">
              <div className="flex items-center justify-between gap-4 mb-5">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-800">Gantt Chart</h3>
                  <p className="text-sm text-slate-500">
                    {simulationResults.numberOfServers > 1
                      ? "One timeline per server; each block is a customer being served on that server."
                      : "Single-server service intervals for each customer."}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <div className="min-w-[900px] space-y-4">
                  <div className="flex text-[10px] font-black uppercase tracking-widest text-slate-400 pl-28">
                    {Array.from({ length: 11 }, (_, index) => (
                      <div key={index} className="flex-1 text-center">
                        {(simulationResults.totalSimulationTime * (index / 10)).toFixed(0)}
                      </div>
                    ))}
                  </div>

                  {simulationResults.numberOfServers > 1 ? (
                    // Per-server timelines: each server gets a single row with all the
                    // customers it served laid out along the shared time axis.
                    Array.from({ length: simulationResults.numberOfServers }, (_, serverIndex) => {
                      const serverNo = serverIndex + 1;
                      const serverRows = simulationResults.customers.filter((row) => row.serverNumber === serverNo);
                      return (
                        <div key={serverNo} className="flex items-center gap-4">
                          <div className="w-24 text-right text-sm font-bold text-slate-600">Server {serverNo}</div>
                          <div className="relative h-9 flex-1 rounded-full bg-slate-100 overflow-hidden">
                            {serverRows.map((row) => (
                              <div
                                key={row.customerNo}
                                className={`absolute top-1 bottom-1 rounded-full flex items-center justify-center text-[10px] font-bold text-white ${row.waited ? 'bg-amber-400' : 'bg-emerald-500'}`}
                                style={{
                                  left: `${(row.serviceStartTime / Math.max(simulationResults.totalSimulationTime, 1)) * 100}%`,
                                  width: `${((row.serviceEndTime - row.serviceStartTime) / Math.max(simulationResults.totalSimulationTime, 1)) * 100}%`,
                                }}
                                title={`C${row.customerNo}: Start ${row.serviceStartTime.toFixed(2)}, End ${row.serviceEndTime.toFixed(2)}`}
                              >
                                C{row.customerNo}
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    simulationResults.customers.map((row) => (
                      <div key={row.customerNo} className="flex items-center gap-4">
                        <div className="w-24 text-right text-sm font-bold text-slate-600">C{row.customerNo}</div>
                        <div className="relative h-9 flex-1 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`absolute top-1 bottom-1 rounded-full ${row.waited ? 'bg-amber-400' : 'bg-emerald-500'}`}
                            style={{
                              left: `${(row.serviceStartTime / Math.max(simulationResults.totalSimulationTime, 1)) * 100}%`,
                              width: `${((row.serviceEndTime - row.serviceStartTime) / Math.max(simulationResults.totalSimulationTime, 1)) * 100}%`,
                            }}
                            title={`Start ${row.serviceStartTime.toFixed(2)}, End ${row.serviceEndTime.toFixed(2)}`}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {showObserved && observedResults && (
          <div className="space-y-8 animate-in zoom-in-95 duration-500 mb-10">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <ResultBox label="Arrival Rate (λ)" value={observedResults.lambda.toFixed(4)} sub="/min" />
              <ResultBox label="Service Rate (μ)" value={observedResults.mu.toFixed(4)} sub="/min" />
              <ResultBox label="System Utilization (ρ)" value={(observedResults.rho * 100).toFixed(2)} sub="%" />
              <ResultBox label="Probability of Waiting" value={(observedResults.probabilityOfWaiting * 100).toFixed(2)} sub="%" />
              <ResultBox label="Avg Interarrival" value={observedResults.averageInterArrivalTime.toFixed(4)} sub="min" />
              <ResultBox label="Avg Service" value={observedResults.averageServiceTime.toFixed(4)} sub="min" />
              <ResultBox label="Avg Wait" value={observedResults.averageWaitTime.toFixed(4)} sub="min" />
              <ResultBox label="Avg Turnaround" value={observedResults.averageTurnaroundTime.toFixed(4)} sub="min" />
              <ResultBox label="Avg Response" value={observedResults.averageResponseTime.toFixed(4)} sub="min" />
              <ResultBox label="Server Utilization" value={(observedResults.serverUtilization * 100).toFixed(2)} sub="%" />
              <ResultBox label="Customers" value={observedResults.customers.length.toString()} />
              <ResultBox label="Total Time" value={observedResults.totalSimulationTime.toFixed(4)} sub="min" />
            </div>

            <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6 overflow-x-auto">
              <div className="flex items-center justify-between gap-4 mb-5">
                <div>
                  <h3 className="text-lg font-extrabold text-slate-800">Observed Data Simulation Table</h3>
                  <p className="text-sm text-slate-500">Start, End, Wait, Turnaround, and Response computed from the recorded interarrival, arrival, and service times.</p>
                </div>
              </div>

              <table className="min-w-[1100px] w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="text-left py-3 pr-4">Cust.</th>
                    {observedResults.numberOfServers > 1 && <th className="text-left py-3 pr-4">Server</th>}
                    <th className="text-left py-3 pr-4">Interarrival</th>
                    <th className="text-left py-3 pr-4">Arrival</th>
                    <th className="text-left py-3 pr-4">Service</th>
                    <th className="text-left py-3 pr-4">Start</th>
                    <th className="text-left py-3 pr-4">End</th>
                    <th className="text-left py-3 pr-4">Wait</th>
                    <th className="text-left py-3 pr-4">Turnaround</th>
                    <th className="text-left py-3 pr-4">Response</th>
                  </tr>
                </thead>
                <tbody>
                  {observedResults.customers.map((row) => (
                    <tr key={row.customerNo} className="border-b border-slate-100 last:border-b-0">
                      <td className="py-3 pr-4 font-semibold text-slate-800">{row.customerNo}</td>
                      {observedResults.numberOfServers > 1 && <td className="py-3 pr-4 font-semibold text-indigo-600">S{row.serverNumber}</td>}
                      <td className="py-3 pr-4">{row.interArrivalTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.arrivalTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.serviceTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.serviceStartTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.serviceEndTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.waitTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.turnaroundTime.toFixed(4)}</td>
                      <td className="py-3 pr-4">{row.responseTime.toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!isSimulation && results && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 animate-in zoom-in-95 duration-500">
            <ResultBox label="Arrival Rate (λ)" value={results.lambda.toFixed(4)} sub="/min" />
            <ResultBox label="Service Rate (μ)" value={results.mu.toFixed(4)} sub="/min" />
            <ResultBox label="System Utilization" value={(results.rho * 100).toFixed(2)} sub="%" />
            <ResultBox label="Prob. Idle (P0)" value={(results.p0 * 100).toFixed(2)} sub="%" />
            <ResultBox label="Jobs in Queue (Lq)" value={results.lq.toFixed(4)} />
            <ResultBox label="Queue Wait (Wq)" value={results.wq.toFixed(2)} sub="min" />
            <ResultBox label="Jobs in System (L)" value={results.l.toFixed(4)} />
            <ResultBox label="System Wait (W)" value={results.w.toFixed(2)} sub="min" />
          </div>
        )}
      </main>
    </div>
  );
}

function TimeField({ label, value, type, unit, onValueChange, onTypeChange, onUnitChange }: TimeFieldProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-between items-center px-1">
        <label className="text-sm font-black text-slate-700 uppercase tracking-tight">{label}</label>
        <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
          {/* <button 
            onClick={() => onTypeChange('mean')}
            className={`px-4 py-1.5 rounded-lg text-[10px] font-black transition-all ${type === 'mean' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-400 hover:text-slate-600'}`}
          >
            MEAN
          </button> */}
          <button 
            onClick={() => onTypeChange('rate')}
            className={`px-4 py-1.5 rounded-lg text-[10px] font-black transition-all ${type === 'rate' ? 'bg-white shadow-sm text-indigo-600' : 'text-slate-400'}`}
          >
            RATE
          </button>
        </div>
      </div>
      
      <div className="flex gap-3">
        <div className="relative flex-1 group">
          <input
            type="number"
            min={0}
            className="w-full p-4 pl-12 bg-slate-50 rounded-2xl border-2 border-transparent group-hover:bg-slate-100 focus:bg-white focus:border-indigo-400 outline-none transition-all font-semibold"
            placeholder={type === 'mean' ? "Time per job..." : "Jobs per unit..."}
            value={value}
            onChange={(e) => onValueChange(e.target.value)}
          />
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-indigo-500 transition-colors">
            {type === 'mean' ? <Clock size={20}/> : <Zap size={20}/>}
          </span>
        </div>
        <select 
          className="p-4 bg-slate-50 rounded-2xl text-xs font-black border-2 border-transparent focus:border-indigo-400 outline-none cursor-pointer hover:bg-slate-100 transition-colors"
          value={unit}
          onChange={(e) => onUnitChange(e.target.value as TimeUnit)}
        >
          <option value="min">MIN</option>
          <option value="hour">HRS</option>
        </select>
      </div>
    </div>
  );
}

function VarianceField({ label, value, unit, onValueChange, onUnitChange }: VarianceFieldProps) {
  return (
    <div className="flex flex-col gap-2 p-5 bg-slate-50 rounded-[1.75rem] border border-slate-100">
      <div className="flex items-center justify-between gap-3">
        <label className="text-xs font-bold text-slate-500 uppercase">{label}</label>
        <select
          className="p-3 bg-white rounded-xl text-[11px] font-black border border-slate-200 outline-none cursor-pointer hover:border-indigo-300 transition-colors"
          value={unit}
          onChange={(e) => onUnitChange(e.target.value as TimeUnit)}
        >
          <option value="min">MIN^2</option>
          <option value="hour">HRS^2</option>
        </select>
      </div>
      <input
        type="number"
        min={0}
        className="p-4 bg-white rounded-2xl border-2 border-slate-100 focus:border-indigo-400 outline-none transition-all font-semibold"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
      />
      <p className="text-[11px] text-slate-400">Variance is interpreted in the selected time unit squared.</p>
    </div>
  );
}

function ResultBox({ label, value, sub }: any) {
  return (
    <div className="p-6 rounded-[2rem] bg-white shadow-sm border border-slate-100 hover:border-indigo-100 hover:shadow-md transition-all group">
      <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest mb-2 group-hover:text-indigo-400 transition-colors">{label}</p>
      <div className="flex items-baseline gap-1">
        <span className="text-3xl font-bold text-slate-800 tracking-tight">{value}</span>
        {sub && <span className="text-sm font-bold text-slate-400">{sub}</span>}
      </div>
    </div>
  );
}