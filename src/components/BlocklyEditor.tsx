import React, { useEffect, useImperativeHandle, useRef } from 'react';
import * as Blockly from 'blockly';
import {
  analyzeWorkspace,
  buildToolboxConfig,
  generateWorkspaceCode,
  getThemeForCategory,
  registerMazeBlocks,
} from '../blockly/blocks';
import { StaticAnalysisInput } from '../shared/mazeEngine';
import { CATEGORY_MAP } from '../shared/levels';
import { LevelDef } from '../shared/types';

export interface BlocklyEditorHandle {
  getCodeAndAnalysis: () => {
    executableCode: string;
    readableCode: string;
    analysis: StaticAnalysisInput;
  };
  highlightBlock: (blockId: string | null) => void;
  resetWorkspace: () => void;
}

interface BlocklyEditorProps {
  level: LevelDef;
  onWorkspaceChange: (info: {
    userBlockCount: number;
    readableCode: string;
    extraTopBlocks: boolean;
  }) => void;
}

function buildInitialXml(level: LevelDef): string {
  const inner = level.startBlocksXml
    ? `<next>${level.startBlocksXml}</next>`
    : '';
  return `<xml xmlns="https://developers.google.com/blockly/xml">
    <block type="when_run" x="24" y="24" deletable="false" movable="false">${inner}</block>
  </xml>`;
}

export const BlocklyEditor = React.forwardRef<
  BlocklyEditorHandle,
  BlocklyEditorProps
>(({ level, onWorkspaceChange }, ref) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);
  const onChangeRef = useRef(onWorkspaceChange);
  onChangeRef.current = onWorkspaceChange;

  const loadStarterBlocks = (ws: Blockly.WorkspaceSvg, lvl: LevelDef) => {
    ws.clear();
    const dom = Blockly.utils.xml.textToDom(buildInitialXml(lvl));
    Blockly.Xml.domToWorkspace(dom, ws);
    ws.scroll(0, 0);
  };

  useEffect(() => {
    registerMazeBlocks();
    if (!containerRef.current) return;

    const meta = CATEGORY_MAP[level.category];
    const ws = Blockly.inject(containerRef.current, {
      toolbox: buildToolboxConfig(level.toolbox),
      theme: getThemeForCategory(level.category),
      renderer: 'zelos',
      media: '/blockly-media/',
      trashcan: true,
      scrollbars: true,
      sounds: false, // We synthesize offline robotics SFX cleanly
      zoom: {
        controls: true,
        wheel: false,
        startScale: meta.blockScale,
        maxScale: 1.45,
        minScale: 0.7,
        scaleSpeed: 1.1,
      },
      grid: {
        spacing: 22,
        length: 3,
        colour: level.category === 'grade56' ? '#2B246C' : '#D5E6F6',
        snap: true,
      },
    });

    workspaceRef.current = ws;
    loadStarterBlocks(ws, level);

    const emitChange = () => {
      if (!workspaceRef.current) return;
      const analysis = analyzeWorkspace(workspaceRef.current);
      const { readableCode } = generateWorkspaceCode(workspaceRef.current);
      onChangeRef.current({
        userBlockCount: analysis.userBlockCount,
        readableCode,
        extraTopBlocks: analysis.extraTopBlocks,
      });
    };

    const listener = (event: Blockly.Events.Abstract) => {
      if (event.isUiEvent) return;
      emitChange();
    };
    ws.addChangeListener(listener);
    emitChange();

    const resizeObserver = new ResizeObserver(() => {
      if (workspaceRef.current) {
        Blockly.svgResize(workspaceRef.current);
      }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      ws.removeChangeListener(listener);
      ws.dispose();
      workspaceRef.current = null;
    };
  }, [level.id]);

  useImperativeHandle(ref, () => ({
    getCodeAndAnalysis() {
      const ws = workspaceRef.current;
      if (!ws) {
        return {
          executableCode: '',
          readableCode: '',
          analysis: {
            userBlockCount: 0,
            extraTopBlocks: false,
            hasEmptyContainerBlock: false,
            usedBlockTypes: new Set<string>(),
          },
        };
      }
      const { executableCode, readableCode } = generateWorkspaceCode(ws);
      const analysis = analyzeWorkspace(ws);
      return { executableCode, readableCode, analysis };
    },
    highlightBlock(blockId: string | null) {
      workspaceRef.current?.highlightBlock(blockId);
    },
    resetWorkspace() {
      if (workspaceRef.current) {
        loadStarterBlocks(workspaceRef.current, level);
      }
    },
  }));

  return (
    <div className="blockly-shell">
      <div ref={containerRef} className="blockly-canvas" />
    </div>
  );
});

BlocklyEditor.displayName = 'BlocklyEditor';
