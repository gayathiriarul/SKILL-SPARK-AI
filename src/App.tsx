import React from 'react';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { AppProvider, useApp } from './context/AppContext';
import { AssessmentView } from './views/AssessmentView';
import { CareerPathView } from './views/CareerPathView';
import { CareerReadinessView } from './views/CareerReadinessView';
import { CareerRecommendationsView } from './views/CareerRecommendationsView';
import { InterviewPrepView } from './views/InterviewPrepView';
import { LearningTrainingView } from './views/LearningTrainingView';
import { OverviewView } from './views/OverviewView';
import { ProfileView } from './views/ProfileView';
import { ProjectWorkspaceView } from './views/ProjectWorkspaceView';
import { RealWorldProjectsView } from './views/RealWorldProjectsView';
import { ResumeAnalysisView } from './views/ResumeAnalysisView';
import { ResumeBuilderView } from './views/ResumeBuilderView';
import { SettingsView } from './views/SettingsView';
import { SkillGapView } from './views/SkillGapView';

function MainRouter() {
  const { authMode, activeSection } = useApp();

  if (authMode === 'loading') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">Loading SkillSpark AI workspace...</div>
      </div>
    );
  }

  if (authMode === 'signed_out') {
    return <AuthScreen />;
  }

  return (
    <Layout>
      {activeSection === 'overview' && <OverviewView />}
      {activeSection === 'profile' && <ProfileView />}
      {activeSection === 'resume-analysis' && <ResumeAnalysisView />}
      {activeSection === 'career-recommendations' && <CareerRecommendationsView />}
      {activeSection === 'career-path' && <CareerPathView />}
      {activeSection === 'skill-gaps' && <SkillGapView />}
      {activeSection === 'assessment' && <AssessmentView />}
      {activeSection === 'learning' && <LearningTrainingView />}
      {activeSection === 'projects' && <RealWorldProjectsView />}
      {activeSection === 'workspace' && <ProjectWorkspaceView />}
      {activeSection === 'resume-builder' && <ResumeBuilderView />}
      {activeSection === 'interview-prep' && <InterviewPrepView />}
      {activeSection === 'readiness' && <CareerReadinessView />}
      {activeSection === 'settings' && <SettingsView />}
    </Layout>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
