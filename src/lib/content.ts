export interface FileNode {
  name: string;
  type: "file" | "folder";
  tag?: string;
  tagColor?: string;
  icon?: string; // custom icon character
  id?: string; // content key
  children?: FileNode[];
}

export interface ContentPage {
  title: string;
  subtitle?: string;
  body: string; // HTML content
}

export const FILE_TREE: FileNode[] = [
  {
    name: "anton-benfey",
    type: "folder",
    children: [
      { name: "README.md", type: "file", id: "welcome", tag: "welcome", tagColor: "var(--accent)", icon: "◈" },
      {
        name: "sre",
        type: "folder",
        children: [
          { name: "philosophy.md", type: "file", id: "sre-philosophy", tag: "sre", tagColor: "var(--tag-sre)", icon: "☰" },
          { name: "incident-response.md", type: "file", id: "sre-incidents", tag: "sre", tagColor: "var(--tag-sre)", icon: "☰" },
          { name: "observability.md", type: "file", id: "sre-observability", tag: "sre", tagColor: "var(--tag-sre)", icon: "☰" },
          { name: "platform.md", type: "file", id: "sre-platform", tag: "sre", tagColor: "var(--tag-sre)", icon: "☰" },
        ],
      },
      {
        name: "ai-adoption",
        type: "folder",
        children: [
          { name: "strategy.md", type: "file", id: "ai-strategy", tag: "ai", tagColor: "var(--tag-ai)", icon: "◇" },
          { name: "agentic-workflows.md", type: "file", id: "ai-agentic", tag: "ai", tagColor: "var(--tag-ai)", icon: "◇" },
          { name: "tooling-setup.md", type: "file", id: "ai-tooling", tag: "ai", tagColor: "var(--tag-ai)", icon: "{}" },
          { name: "experiments.md", type: "file", id: "ai-experiments", tag: "ai", tagColor: "var(--tag-ai)", icon: "◇" },
        ],
      },
      {
        name: "ai-for-sre",
        type: "folder",
        children: [
          { name: "ai-incident-response.md", type: "file", id: "aisre-incidents", tag: "ai+sre", tagColor: "var(--tag-ops)", icon: "⚙" },
          { name: "toil-reduction.md", type: "file", id: "aisre-toil", tag: "ai+sre", tagColor: "var(--tag-ops)", icon: "⚙" },
          { name: "automated-runbooks.md", type: "file", id: "aisre-runbooks", tag: "ai+sre", tagColor: "var(--tag-ops)", icon: "⚙" },
        ],
      },
      { name: "experience.md", type: "file", id: "experience", tag: "career", tagColor: "var(--tag-ops)", icon: "◈" },
      { name: "contact.md", type: "file", id: "contact", tag: "links", tagColor: "var(--tag-code)", icon: "↗" },
    ],
  },
];

export const CONTENT: Record<string, ContentPage> = {
  welcome: {
    title: "Anton Benfey",
    subtitle: "SRE · AI Adoption · Agentic Workflows",
    body: `
      <p class="intro">Site Reliability Engineer driving AI adoption across engineering organizations. I build agentic workflows, experiment with AI tooling, and apply it to make SRE better.</p>

      <div class="card-grid">
        <div class="card" data-nav="sre-philosophy">
          <div class="card-icon">⚡</div>
          <h3>SRE</h3>
          <p>Reliability engineering, incident response, observability, and platform work.</p>
        </div>
        <div class="card" data-nav="ai-strategy">
          <div class="card-icon">🤖</div>
          <h3>AI Adoption</h3>
          <p>Driving org-wide AI adoption, building agentic workflows, experimenting with tooling.</p>
        </div>
        <div class="card" data-nav="aisre-incidents">
          <div class="card-icon">🔮</div>
          <h3>AI + SRE</h3>
          <p>Where AI meets reliability — automated runbooks, intelligent incident response, toil reduction.</p>
        </div>
        <div class="card" data-nav="experience">
          <div class="card-icon">📋</div>
          <h3>Experience</h3>
          <p>Work history and the projects that shaped how I think.</p>
        </div>
      </div>

      <p class="hint">Open a file in the sidebar to explore. Each file is a topic.</p>
    `,
  },
  "sre-philosophy": {
    title: "SRE Philosophy",
    subtitle: "How I think about reliability",
    body: `<p class="placeholder">Content coming soon — Anton's approach to SRE, error budgets, SLOs, and building reliable systems at scale.</p>`,
  },
  "sre-incidents": {
    title: "Incident Response",
    subtitle: "Patterns and practices",
    body: `<p class="placeholder">Content coming soon — incident response frameworks, on-call practices, and lessons learned.</p>`,
  },
  "sre-observability": {
    title: "Observability",
    subtitle: "Seeing what matters",
    body: `<p class="placeholder">Content coming soon — monitoring, alerting, dashboards, and observability philosophy.</p>`,
  },
  "sre-platform": {
    title: "Platform Engineering",
    subtitle: "Infrastructure as a product",
    body: `<p class="placeholder">Content coming soon — Kubernetes, Terraform, CI/CD, and platform work.</p>`,
  },
  "ai-strategy": {
    title: "AI Adoption Strategy",
    subtitle: "Driving change across an org",
    body: `<p class="placeholder">Content coming soon — how Anton drove AI adoption across engineering, overcoming resistance, measuring impact.</p>`,
  },
  "ai-agentic": {
    title: "Agentic Workflows",
    subtitle: "AI that acts, not just answers",
    body: `<p class="placeholder">Content coming soon — building agentic workflows with Claude Code, automation patterns, and real examples.</p>`,
  },
  "ai-tooling": {
    title: "AI Tooling Setup",
    subtitle: "The stack that works",
    body: `<p class="placeholder">Content coming soon — Claude Code setup, MCP servers, plugins, skills, and the full AI-assisted development workflow.</p>`,
  },
  "ai-experiments": {
    title: "Experiments",
    subtitle: "What I've tried and what I've learned",
    body: `<p class="placeholder">Content coming soon — experiments with different AI tools, workflows, and approaches.</p>`,
  },
  "aisre-incidents": {
    title: "AI-Powered Incident Response",
    subtitle: "Where AI meets SRE",
    body: `<p class="placeholder">Content coming soon — using AI to accelerate incident response, automated diagnostics, intelligent alerting.</p>`,
  },
  "aisre-toil": {
    title: "Toil Reduction",
    subtitle: "Eliminating repetitive work with AI",
    body: `<p class="placeholder">Content coming soon — identifying and eliminating toil with AI automation.</p>`,
  },
  "aisre-runbooks": {
    title: "Automated Runbooks",
    subtitle: "From docs to agents",
    body: `<p class="placeholder">Content coming soon — turning static runbooks into agentic workflows that execute themselves.</p>`,
  },
  experience: {
    title: "Experience",
    subtitle: "Work history",
    body: `<p class="placeholder">Content coming soon — career timeline and key projects.</p>`,
  },
  contact: {
    title: "Contact & Links",
    subtitle: "Get in touch",
    body: `
      <p class="intro" style="max-width: 480px;">Best way to reach me is email. Always happy to talk SRE, AI adoption, or agentic workflows.</p>

      <div class="contact-grid">
        <a href="mailto:anton.benfey@gmail.com" class="contact-card contact-card--email">
          <div class="contact-card-icon">@</div>
          <div class="contact-card-body">
            <div class="contact-card-label">Email</div>
            <div class="contact-card-value">anton.benfey@gmail.com</div>
          </div>
          <span class="contact-card-arrow">→</span>
        </a>

        <a href="https://github.com/Benfey" target="_blank" rel="noopener noreferrer" class="contact-card contact-card--github">
          <div class="contact-card-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z"/></svg>
          </div>
          <div class="contact-card-body">
            <div class="contact-card-label">GitHub</div>
            <div class="contact-card-value">@Benfey</div>
          </div>
          <span class="contact-card-arrow">→</span>
        </a>

        <a href="https://www.linkedin.com/in/anton-benfey/" target="_blank" rel="noopener noreferrer" class="contact-card contact-card--linkedin">
          <div class="contact-card-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
          </div>
          <div class="contact-card-body">
            <div class="contact-card-label">LinkedIn</div>
            <div class="contact-card-value">anton-benfey</div>
          </div>
          <span class="contact-card-arrow">→</span>
        </a>
      </div>

      <div class="contact-hint">
        <span style="color: var(--accent-dim)">$</span> echo "Let's build something."
      </div>
    `,
  },
};
