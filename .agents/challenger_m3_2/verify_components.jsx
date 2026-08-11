import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { FedWatchProbabilityPanel } from '../../src/components/events/FedWatchProbabilityPanel.jsx';
import { PceTrackerPanel } from '../../src/components/events/PceTrackerPanel.jsx';
import { ImpactRadarChart } from '../../src/components/events/ImpactRadarChart.jsx';
import { SectorTransmissionMatrix } from '../../src/components/events/SectorTransmissionMatrix.jsx';

// Mock recharts components if needed during SSR or node test
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

function stripHtml(html) {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
}

console.log('--- STARTING DETAILED COMPONENT RENDER VERIFICATION ---');

function testFedWatch() {
  console.log('\n--- FedWatchProbabilityPanel ---');
  // 1. null
  const htmlNull = ReactDOMServer.renderToString(React.createElement(FedWatchProbabilityPanel, { fedWatchData: null }));
  console.log('Null prop text:', stripHtml(htmlNull));

  // 2. undefined
  const htmlUndef = ReactDOMServer.renderToString(React.createElement(FedWatchProbabilityPanel, { fedWatchData: undefined }));
  console.log('Undefined prop text:', stripHtml(htmlUndef));

  // 3. Valid dynamic data
  const sampleData = { meetingDate: '2026-09-18', cut25bp: 85, cut50bp: 15, holdRate: 0, comment: '联储按步就班降息' };
  const htmlData = ReactDOMServer.renderToString(React.createElement(FedWatchProbabilityPanel, { fedWatchData: sampleData }));
  console.log('Valid prop text:', stripHtml(htmlData));
}

function testPceTracker() {
  console.log('\n--- PceTrackerPanel ---');
  // 1. null
  const htmlNull = ReactDOMServer.renderToString(React.createElement(PceTrackerPanel, { pceData: null }));
  console.log('Null prop text:', stripHtml(htmlNull));

  // 2. empty array
  const htmlEmpty = ReactDOMServer.renderToString(React.createElement(PceTrackerPanel, { pceData: [] }));
  console.log('Empty array text:', stripHtml(htmlEmpty));

  // 3. Valid dynamic data
  const sampleData = [{ month: '2026-06', corePceYoY: 2.6 }, { month: '2026-07', corePceYoY: 2.5 }];
  const htmlData = ReactDOMServer.renderToString(React.createElement(PceTrackerPanel, { pceData: sampleData }));
  console.log('Valid array text:', stripHtml(htmlData));
}

function testImpactRadar() {
  console.log('\n--- ImpactRadarChart ---');
  // 1. null
  const htmlNull = ReactDOMServer.renderToString(React.createElement(ImpactRadarChart, { eventTitle: 'Test Event', radarScores: null }));
  console.log('Null prop text:', stripHtml(htmlNull));

  // 2. undefined
  const htmlUndef = ReactDOMServer.renderToString(React.createElement(ImpactRadarChart, { eventTitle: 'Test Event', radarScores: undefined }));
  console.log('Undefined prop text:', stripHtml(htmlUndef));

  // 3. Valid dynamic data
  const sampleScores = { usTech: 90, chinaEquities: 60, semisAI: 95, bondsRates: 80, emergingMkts: 70, sentiment: 85 };
  const htmlData = ReactDOMServer.renderToString(React.createElement(ImpactRadarChart, { eventTitle: 'AI Core', radarScores: sampleScores }));
  console.log('Valid prop text:', stripHtml(htmlData));
}

function testSectorMatrix() {
  console.log('\n--- SectorTransmissionMatrix ---');
  // 1. null
  const htmlNull = ReactDOMServer.renderToString(React.createElement(SectorTransmissionMatrix, { eventTitle: 'Test Event', benefitedSectors: null }));
  console.log('Null prop text:', stripHtml(htmlNull));

  // 2. empty array
  const htmlEmpty = ReactDOMServer.renderToString(React.createElement(SectorTransmissionMatrix, { eventTitle: 'Test Event', benefitedSectors: [] }));
  console.log('Empty array text:', stripHtml(htmlEmpty));

  // 3. Valid dynamic data
  const sampleSectors = ['光模块/CPO', '半导体晶圆代工', '服务器液冷'];
  const htmlData = ReactDOMServer.renderToString(React.createElement(SectorTransmissionMatrix, { eventTitle: 'AI CapEx', benefitedSectors: sampleSectors }));
  console.log('Valid array text:', stripHtml(htmlData));
}

testFedWatch();
testPceTracker();
testImpactRadar();
testSectorMatrix();

console.log('\n--- VERIFICATION COMPLETED SUCCESSFULLY ---');
