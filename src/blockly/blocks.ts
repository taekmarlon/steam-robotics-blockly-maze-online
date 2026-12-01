import * as Blockly from 'blockly';
import { javascriptGenerator, Order } from 'blockly/javascript';
import { StaticAnalysisInput } from '../shared/mazeEngine';
import { GradeCategory, ToolboxBlockType } from '../shared/types';

let registered = false;

export const STEAM_LIGHT_THEME = Blockly.Theme.defineTheme('steamRoboticsLight', {
  name: 'steamRoboticsLight',
  base: Blockly.Themes.Classic,
  blockStyles: {
    event_blocks: {
      colourPrimary: '#F7B928',
      colourSecondary: '#D99B0E',
      colourTertiary: '#B47E04',
    },
    action_blocks: {
      colourPrimary: '#29B5E8',
      colourSecondary: '#1B95C4',
      colourTertiary: '#0F749C',
    },
    loop_blocks: {
      colourPrimary: '#E9356D',
      colourSecondary: '#C42356',
      colourTertiary: '#991841',
    },
    logic_blocks: {
      colourPrimary: '#5BB875',
      colourSecondary: '#43965A',
      colourTertiary: '#2F7242',
    },
  },
  componentStyles: {
    workspaceBackgroundColour: '#F6FAFE',
    toolboxBackgroundColour: '#1C1557',
    toolboxForegroundColour: '#FFFFFF',
    flyoutBackgroundColour: '#EDF4FC',
    flyoutForegroundColour: '#1C1557',
    flyoutOpacity: 0.98,
    scrollbarColour: '#94A3B8',
    insertionMarkerColour: '#E9356D',
    insertionMarkerOpacity: 0.4,
    cursorColour: '#E9356D',
  },
  fontStyle: {
    family: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    weight: '600',
    size: 13,
  },
});

export const STEAM_CYBER_THEME = Blockly.Theme.defineTheme('steamRoboticsCyber', {
  name: 'steamRoboticsCyber',
  base: Blockly.Themes.Classic,
  blockStyles: {
    event_blocks: {
      colourPrimary: '#F59E0B',
      colourSecondary: '#D97706',
      colourTertiary: '#B45309',
    },
    action_blocks: {
      colourPrimary: '#0EA5E9',
      colourSecondary: '#0284C7',
      colourTertiary: '#0369A1',
    },
    loop_blocks: {
      colourPrimary: '#E11D48',
      colourSecondary: '#BE123C',
      colourTertiary: '#9F1239',
    },
    logic_blocks: {
      colourPrimary: '#10B981',
      colourSecondary: '#059669',
      colourTertiary: '#047857',
    },
  },
  componentStyles: {
    workspaceBackgroundColour: '#120E36',
    toolboxBackgroundColour: '#1C1557',
    toolboxForegroundColour: '#F8FAFC',
    flyoutBackgroundColour: '#1B164A',
    flyoutForegroundColour: '#E2E8F0',
    flyoutOpacity: 0.98,
    scrollbarColour: '#475569',
    insertionMarkerColour: '#29B5E8',
    insertionMarkerOpacity: 0.5,
    cursorColour: '#F7B928',
  },
  fontStyle: {
    family: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    weight: '600',
    size: 12,
  },
});

export function registerMazeBlocks(): void {
  if (registered) return;
  registered = true;

  // 1. Root Event Hat Block: when_run
  Blockly.Blocks['when_run'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField('⚡ when run');
      this.setNextStatement(true);
      this.setStyle('event_blocks');
      this.setDeletable(false);
      this.setMovable(false);
      this.setTooltip('Code attached below this block runs when you press Run.');
    },
  };

  // 2. Move Forward
  Blockly.Blocks['maze_moveForward'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField('⬆ move forward');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('action_blocks');
      this.setTooltip('Move the robot forward 1 tile.');
    },
  };

  // 3. Turn Left / Right (with dropdown, matching Code.org Maze!)
  Blockly.Blocks['maze_turn'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField(
        new Blockly.FieldDropdown([
          ['↺ turn left', 'turnLeft'],
          ['↻ turn right', 'turnRight'],
        ]),
        'DIR'
      );
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('action_blocks');
      this.setTooltip('Rotate the robot 90 degrees left or right.');
    },
  };

  // 4. Repeat N Times (custom dropdown 2..10 matching Code.org Maze!)
  Blockly.Blocks['controls_repeat'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField('🔁 repeat')
        .appendField(
          new Blockly.FieldDropdown([
            ['2', '2'],
            ['3', '3'],
            ['4', '4'],
            ['5', '5'],
            ['6', '6'],
            ['7', '7'],
            ['8', '8'],
            ['9', '9'],
            ['10', '10'],
          ]),
          'TIMES'
        )
        .appendField('times');
      this.appendStatementInput('DO').appendField('do');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('loop_blocks');
      this.setTooltip('Repeat the enclosed robot commands a fixed number of times.');
    },
  };

  // 5. Repeat Until Goal (maze_forever)
  Blockly.Blocks['maze_forever'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput().appendField('🎯 repeat until Energy Core');
      this.appendStatementInput('DO').appendField('do');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('loop_blocks');
      this.setTooltip(
        'Keep repeating the enclosed blocks until the robot reaches the Energy Core.'
      );
    },
  };

  // 6. If Path Sensor (maze_if)
  Blockly.Blocks['maze_if'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField('🧭 if path')
        .appendField(
          new Blockly.FieldDropdown([
            ['ahead', 'isPathForward'],
            ['to the left', 'isPathLeft'],
            ['to the right', 'isPathRight'],
          ]),
          'DIR'
        );
      this.appendStatementInput('DO').appendField('do');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('logic_blocks');
      this.setTooltip(
        'Check the robot sensor in the chosen direction; if open, run the enclosed blocks.'
      );
    },
  };

  // 7. If-Else Path Sensor (maze_ifElse)
  Blockly.Blocks['maze_ifElse'] = {
    init(this: Blockly.Block) {
      this.appendDummyInput()
        .appendField('🧭 if path')
        .appendField(
          new Blockly.FieldDropdown([
            ['ahead', 'isPathForward'],
            ['to the left', 'isPathLeft'],
            ['to the right', 'isPathRight'],
          ]),
          'DIR'
        );
      this.appendStatementInput('DO').appendField('do');
      this.appendStatementInput('ELSE').appendField('else');
      this.setPreviousStatement(true);
      this.setNextStatement(true);
      this.setStyle('logic_blocks');
      this.setTooltip(
        'If the sensor detects an open path, run the first blocks; otherwise run the else blocks.'
      );
    },
  };

  // ============================================================
  // JavaScript Code Generators (with __checkTimeout infinite-loop guard)
  // ============================================================
  javascriptGenerator.forBlock['when_run'] = () => '';

  javascriptGenerator.forBlock['maze_moveForward'] = (block) =>
    `Maze.moveForward('${block.id}');\n`;

  javascriptGenerator.forBlock['maze_turn'] = (block) => {
    const dir = block.getFieldValue('DIR') === 'turnLeft' ? 'turnLeft' : 'turnRight';
    return `Maze.${dir}('${block.id}');\n`;
  };

  javascriptGenerator.forBlock['controls_repeat'] = (block, generator) => {
    const repeats = Number(block.getFieldValue('TIMES') || 5);
    const branch = generator.statementToCode(block, 'DO');
    const loopVar = generator.nameDB_?.getDistinctName(
      'count',
      Blockly.Names.NameType.VARIABLE
    ) || 'count';
    return `for (let ${loopVar} = 0; ${loopVar} < ${repeats}; ${loopVar}++) {\n  Maze.checkTimeout();\n${branch}}\n`;
  };

  javascriptGenerator.forBlock['maze_forever'] = (block, generator) => {
    const branch = generator.statementToCode(block, 'DO');
    return `while (Maze.notDone()) {\n  Maze.checkTimeout();\n${branch}}\n`;
  };

  javascriptGenerator.forBlock['maze_if'] = (block, generator) => {
    const fn = block.getFieldValue('DIR') || 'isPathLeft';
    const branch = generator.statementToCode(block, 'DO');
    return `if (Maze.${fn}('${block.id}')) {\n${branch}}\n`;
  };

  javascriptGenerator.forBlock['maze_ifElse'] = (block, generator) => {
    const fn = block.getFieldValue('DIR') || 'isPathForward';
    const branch0 = generator.statementToCode(block, 'DO');
    const branch1 = generator.statementToCode(block, 'ELSE');
    return `if (Maze.${fn}('${block.id}')) {\n${branch0}} else {\n${branch1}}\n`;
  };

  // Prevent unused import lint
  void Order;
}

export function buildToolboxConfig(
  toolboxBlocks: ToolboxBlockType[]
): Blockly.utils.toolbox.ToolboxDefinition {
  const contents: Blockly.utils.toolbox.ToolboxItemInfo[] = [];

  for (const item of toolboxBlocks) {
    switch (item) {
      case 'maze_moveForward':
        contents.push({ kind: 'block', type: 'maze_moveForward' });
        break;
      case 'maze_turnLeft':
        contents.push({
          kind: 'block',
          type: 'maze_turn',
          fields: { DIR: 'turnLeft' },
        });
        break;
      case 'maze_turnRight':
        contents.push({
          kind: 'block',
          type: 'maze_turn',
          fields: { DIR: 'turnRight' },
        });
        break;
      case 'controls_repeat':
        contents.push({
          kind: 'block',
          type: 'controls_repeat',
          fields: { TIMES: '5' },
        });
        break;
      case 'maze_forever':
        contents.push({ kind: 'block', type: 'maze_forever' });
        break;
      case 'maze_if_left':
        contents.push({
          kind: 'block',
          type: 'maze_if',
          fields: { DIR: 'isPathLeft' },
        });
        break;
      case 'maze_if_right':
        contents.push({
          kind: 'block',
          type: 'maze_if',
          fields: { DIR: 'isPathRight' },
        });
        break;
      case 'maze_ifElse':
        contents.push({
          kind: 'block',
          type: 'maze_ifElse',
          fields: { DIR: 'isPathForward' },
        });
        break;
    }
  }

  return {
    kind: 'flyoutToolbox',
    contents,
  };
}

export function getThemeForCategory(category: GradeCategory): Blockly.Theme {
  return category === 'grade56' ? STEAM_CYBER_THEME : STEAM_LIGHT_THEME;
}

/**
 * Generates both executable JS (with block IDs + checkTimeout guards)
 * and clean readable JS for the "Show Code" student view.
 */
export function generateWorkspaceCode(workspace: Blockly.WorkspaceSvg): {
  executableCode: string;
  readableCode: string;
} {
  javascriptGenerator.init(workspace);
  const topBlocks = workspace.getTopBlocks(true);
  const whenRun = topBlocks.find((b) => b.type === 'when_run');
  if (!whenRun) {
    return { executableCode: '', readableCode: '// Snap blocks under "when run"' };
  }
  const firstChild = whenRun.getNextBlock();
  if (!firstChild) {
    return { executableCode: '', readableCode: '// Snap blocks under "when run"' };
  }

  const executableCode = javascriptGenerator.blockToCode(firstChild) as string;
  const readableCode = executableCode
    .replace(/\s*Maze\.checkTimeout\(\);\n/g, '\n')
    .replace(/Maze\.(moveForward|turnLeft|turnRight|isPathForward|isPathLeft|isPathRight)\('[^']*'\)/g, '$1()')
    .replace(/Maze\.notDone\(\)/g, 'notFinished()')
    .trim();

  return { executableCode, readableCode };
}

/**
 * Performs static workspace analysis matching Code.org's FeedbackUtils:
 * counts user blocks (excluding when_run), detects extra top blocks,
 * empty loop/conditional containers, and used required block variants.
 */
export function analyzeWorkspace(
  workspace: Blockly.WorkspaceSvg
): StaticAnalysisInput {
  const topBlocks = workspace.getTopBlocks(false);
  const whenRun = topBlocks.find((b) => b.type === 'when_run');
  const extraTopBlocks = topBlocks.some((b) => b.type !== 'when_run');

  const usedBlockTypes = new Set<string>();
  let userBlockCount = 0;
  let hasEmptyContainerBlock = false;

  const walk = (block: Blockly.Block | null) => {
    let curr = block;
    while (curr) {
      if (curr.type !== 'when_run') {
        userBlockCount += 1;

        if (curr.type === 'maze_turn') {
          const dir = curr.getFieldValue('DIR');
          usedBlockTypes.add(
            dir === 'turnLeft' ? 'maze_turnLeft' : 'maze_turnRight'
          );
        } else if (curr.type === 'maze_if') {
          const dir = curr.getFieldValue('DIR');
          if (dir === 'isPathLeft') usedBlockTypes.add('maze_if_left');
          else if (dir === 'isPathRight') usedBlockTypes.add('maze_if_right');
          else usedBlockTypes.add('maze_if_ahead');
        } else {
          usedBlockTypes.add(curr.type);
        }

        // Inspect nested statements
        if (
          curr.type === 'controls_repeat' ||
          curr.type === 'maze_forever' ||
          curr.type === 'maze_if'
        ) {
          const inner = curr.getInputTargetBlock('DO');
          if (!inner) hasEmptyContainerBlock = true;
          else walk(inner);
        } else if (curr.type === 'maze_ifElse') {
          const doBlock = curr.getInputTargetBlock('DO');
          const elseBlock = curr.getInputTargetBlock('ELSE');
          if (!doBlock || !elseBlock) hasEmptyContainerBlock = true;
          if (doBlock) walk(doBlock);
          if (elseBlock) walk(elseBlock);
        }
      }
      curr = curr.getNextBlock();
    }
  };

  if (whenRun) {
    walk(whenRun.getNextBlock());
  }

  return {
    userBlockCount,
    extraTopBlocks,
    hasEmptyContainerBlock,
    usedBlockTypes,
  };
}
