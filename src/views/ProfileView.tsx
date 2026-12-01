import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { ExperienceLevel, StudentProfile } from '../types';

function splitCsv(text: string): string[] {
  return text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function ProfileView() {
  const { workspace, saveProfile, busyAction } = useApp();
  const [form, setForm] = useState<StudentProfile | null>(null);
  const [domainsText, setDomainsText] = useState('');
  const [rolesText, setRolesText] = useState('');
  const [languagesText, setLanguagesText] = useState('');
  const [techText, setTechText] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (workspace?.profile) {
      setForm(workspace.profile);
      setDomainsText(workspace.profile.interestedDomains.join(', '));
      setRolesText(workspace.profile.preferredRoles.join(', '));
      setLanguagesText(workspace.profile.preferredLanguages.join(', '));
      setTechText(workspace.profile.preferredTechnologies.join(', '));
    }
  }, [workspace?.profile]);

  if (!form) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!form.name.trim()) {
      setValidationError('Full name is required.');
      return;
    }
    if (!form.email.trim() || !form.email.includes('@')) {
      setValidationError('Please enter a valid email address.');
      return;
    }

    const updated: StudentProfile = {
      ...form,
      name: form.name.trim(),
      email: form.email.trim(),
      interestedDomains: splitCsv(domainsText),
      preferredRoles: splitCsv(rolesText),
      preferredLanguages: splitCsv(languagesText),
      preferredTechnologies: splitCsv(techText),
    };

    await saveProfile(updated);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Student Profile & Preferences</h1>
          <p className="text-sm text-slate-600 mt-1">
            Keep your academic background, preferred technologies, and project history updated. You
            can adjust preferences anytime.
          </p>
        </div>
        <button
          type="submit"
          disabled={busyAction === 'save-profile'}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0 self-start"
        >
          <Save className="w-4 h-4" />
          <span>{busyAction === 'save-profile' ? 'Saving...' : 'Save Profile'}</span>
        </button>
      </div>

      {validationError && (
        <div
          role="alert"
          className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
        >
          {validationError}
        </div>
      )}

      {/* Personal & Academic */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Personal & Academic Details</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name *</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Email *</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              College / University
            </label>
            <input
              type="text"
              value={form.college}
              onChange={(e) => setForm({ ...form, college: e.target.value })}
              placeholder="e.g., State Institute of Technology"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Degree</label>
              <input
                type="text"
                value={form.degree}
                onChange={(e) => setForm({ ...form, degree: e.target.value })}
                placeholder="B.Tech CSE / B.S. CS"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Graduation Year
              </label>
              <input
                type="text"
                value={form.graduationYear}
                onChange={(e) => setForm({ ...form, graduationYear: e.target.value })}
                placeholder="2026"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Career Preferences */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Career Preferences</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Interested Domains (comma-separated)
            </label>
            <input
              type="text"
              value={domainsText}
              onChange={(e) => setDomainsText(e.target.value)}
              placeholder="Healthcare, FinTech, Web Engineering, EdTech"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Preferred Job Roles (comma-separated)
            </label>
            <input
              type="text"
              value={rolesText}
              onChange={(e) => setRolesText(e.target.value)}
              placeholder="Backend Developer, Full Stack Developer, Data Analyst"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Preferred Programming Languages (comma-separated)
            </label>
            <input
              type="text"
              value={languagesText}
              onChange={(e) => setLanguagesText(e.target.value)}
              placeholder="Java, Python, TypeScript, SQL"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Preferred Technologies & Frameworks (comma-separated)
            </label>
            <input
              type="text"
              value={techText}
              onChange={(e) => setTechText(e.target.value)}
              placeholder="React, Spring Boot, PostgreSQL, Docker"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Preferred Work Type
            </label>
            <select
              value={form.preferredWorkType}
              onChange={(e) => setForm({ ...form, preferredWorkType: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              <option value="Internship">Internship</option>
              <option value="Full-Time Entry Level">Full-Time Entry Level</option>
              <option value="Full-Time Entry Level / Internship">
                Full-Time Entry Level / Internship
              </option>
              <option value="Remote / Hybrid Engineering">Remote / Hybrid Engineering</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Current Technical Self-Assessment
            </label>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['Beginner', 'Intermediate', 'Advanced'] as ExperienceLevel[]).map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setForm({ ...form, experienceLevel: level })}
                  className={`flex-1 py-1.5 px-2 text-xs font-medium rounded-md transition-colors ${
                    form.experienceLevel === level
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Career Interests & Goals
          </label>
          <textarea
            rows={2}
            value={form.careerInterests}
            onChange={(e) => setForm({ ...form, careerInterests: e.target.value })}
            placeholder="Describe what kind of engineering problems or industries excite you..."
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>
      </section>

      {/* Experience */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">Experience & Background</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Previous Internships
            </label>
            <textarea
              rows={3}
              value={form.previousInternships}
              onChange={(e) => setForm({ ...form, previousInternships: e.target.value })}
              placeholder="List any internships, or write 'None yet'"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Academic Projects
            </label>
            <textarea
              rows={3}
              value={form.academicProjects}
              onChange={(e) => setForm({ ...form, academicProjects: e.target.value })}
              placeholder="Coursework or capstone projects you completed"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Personal Projects
            </label>
            <textarea
              rows={3}
              value={form.personalProjects}
              onChange={(e) => setForm({ ...form, personalProjects: e.target.value })}
              placeholder="Hackathon or side projects you have built"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Other Technical Experience
            </label>
            <textarea
              rows={3}
              value={form.technicalExperience}
              onChange={(e) => setForm({ ...form, technicalExperience: e.target.value })}
              placeholder="Lab assistantships, coding clubs, open-source contributions..."
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
        </div>
      </section>
    </form>
  );
}
