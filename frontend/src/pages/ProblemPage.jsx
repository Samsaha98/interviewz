import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import toast from "react-hot-toast";
import confetti from "canvas-confetti";

import { PROBLEMS } from "../data/problems";
import Navbar from "../components/Navbar";
import ProblemDescription from "../components/ProblemDescription";
import OutputPanel from "../components/OutputPanel";
import CodeEditorPanel from "../components/CodeEditorPanel";
import MobileTabs from "../components/MobileTabs";
import { executeCode } from "../lib/piston";
import useIsMobile from "../hooks/useIsMobile";

const DEFAULT_PROBLEM = "two-sum";

const normalizeOutput = (output) =>
  output
    .trim()
    .split("\n")
    .map((line) =>
      line
        .trim()
        // remove spaces after [ and before ]
        .replace(/\[\s+/g, "[")
        .replace(/\s+\]/g, "]")
        // normalize spaces around commas
        .replace(/\s*,\s*/g, ",")
    )
    .filter((line) => line.length > 0)
    .join("\n");

function ProblemPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isMobile = useIsMobile();

  // unknown ids fall back to the first problem instead of a blank page
  const currentProblemId = id && PROBLEMS[id] ? id : DEFAULT_PROBLEM;
  const currentProblem = PROBLEMS[currentProblemId];

  const [selectedLanguage, setSelectedLanguage] = useState("javascript");
  const [code, setCode] = useState(currentProblem.starterCode.javascript);
  const [output, setOutput] = useState(null);
  const [testResult, setTestResult] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [mobileTab, setMobileTab] = useState("problem");

  // reset the editor when the problem changes
  useEffect(() => {
    setCode(PROBLEMS[currentProblemId].starterCode[selectedLanguage]);
    setOutput(null);
    setTestResult(null);
    // selectedLanguage intentionally omitted: language switches are handled in handleLanguageChange
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProblemId]);

  const handleLanguageChange = (e) => {
    const newLang = e.target.value;
    setSelectedLanguage(newLang);
    setCode(currentProblem.starterCode[newLang]);
    setOutput(null);
    setTestResult(null);
  };

  const handleProblemChange = (newProblemId) => navigate(`/problem/${newProblemId}`);

  const triggerConfetti = () => {
    confetti({ particleCount: 70, spread: 70, origin: { x: 0.3, y: 0.7 } });
    confetti({ particleCount: 70, spread: 70, origin: { x: 0.7, y: 0.7 } });
  };

  const handleRunCode = async () => {
    setIsRunning(true);
    setOutput(null);
    setTestResult(null);
    if (isMobile) setMobileTab("output");

    const result = await executeCode(selectedLanguage, code);
    setOutput(result);
    setIsRunning(false);

    if (!result.success) {
      toast.error("Your code didn't run. See the output for details.");
      return;
    }

    const expected = currentProblem.expectedOutput[selectedLanguage];
    const passed = normalizeOutput(result.output) === normalizeOutput(expected);
    setTestResult(passed);

    if (passed) {
      triggerConfetti();
      toast.success("All test cases passed");
    } else {
      toast.error("Output doesn't match the expected result");
    }
  };

  const description = (
    <ProblemDescription
      problem={currentProblem}
      currentProblemId={currentProblemId}
      onProblemChange={handleProblemChange}
      allProblems={Object.values(PROBLEMS)}
    />
  );

  const editor = (
    <CodeEditorPanel
      selectedLanguage={selectedLanguage}
      code={code}
      isRunning={isRunning}
      onLanguageChange={handleLanguageChange}
      onCodeChange={setCode}
      onRunCode={handleRunCode}
    />
  );

  const outputPanel = <OutputPanel output={output} testResult={testResult} />;

  return (
    <div className="h-app flex flex-col bg-base-200">
      <Navbar />

      {isMobile ? (
        <>
          <MobileTabs
            active={mobileTab}
            onChange={setMobileTab}
            tabs={[
              { id: "problem", label: "Problem" },
              { id: "code", label: "Code" },
              {
                id: "output",
                label: "Output",
                badge:
                  testResult !== null ? (
                    <span className={`size-1.5 rounded-full ${testResult ? "bg-success" : "bg-error"}`} />
                  ) : null,
              },
            ]}
          />
          <div className="relative min-h-0 flex-1">
            <div className={`absolute inset-0 ${mobileTab === "problem" ? "" : "hidden"}`}>{description}</div>
            <div className={`absolute inset-0 ${mobileTab === "code" ? "" : "hidden"}`}>{editor}</div>
            <div className={`absolute inset-0 ${mobileTab === "output" ? "" : "hidden"}`}>{outputPanel}</div>
          </div>
        </>
      ) : (
        <div className="min-h-0 flex-1">
          <PanelGroup direction="horizontal">
            <Panel defaultSize={40} minSize={25}>
              {description}
            </Panel>

            <PanelResizeHandle className="w-px bg-base-300 transition-colors hover:bg-primary data-[resize-handle-state=drag]:bg-primary" />

            <Panel defaultSize={60} minSize={30}>
              <PanelGroup direction="vertical">
                <Panel defaultSize={68} minSize={30}>
                  {editor}
                </Panel>
                <PanelResizeHandle className="h-px bg-base-300 transition-colors hover:bg-primary data-[resize-handle-state=drag]:bg-primary" />
                <Panel defaultSize={32} minSize={15}>
                  {outputPanel}
                </Panel>
              </PanelGroup>
            </Panel>
          </PanelGroup>
        </div>
      )}
    </div>
  );
}

export default ProblemPage;
