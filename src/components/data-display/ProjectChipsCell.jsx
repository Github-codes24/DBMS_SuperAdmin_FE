import { useState } from 'react';
import { createPortal } from 'react-dom';

export function ProjectChipsCell({ projects = [], onSelectProject }) {
  const [popover, setPopover] = useState(null);

  if (!projects || projects.length === 0) {
    return '—';
  }

  const first = projects[0];
  const remaining = projects.length - 1;

  return (
    <>
      <div className="project-links-list">
        <button
          type="button"
          className="project-link-chip"
          title={`View project ${first.name}`}
          onClick={() => onSelectProject(first.id)}
        >
          {first.name}
        </button>

        {remaining > 0 && (
          <button
            type="button"
            className="project-more-btn"
            aria-expanded={Boolean(popover)}
            title={`View all ${projects.length} assigned projects`}
            onClick={(e) => {
              e.stopPropagation();
              if (popover) {
                setPopover(null);
                return;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              const openUpwards = rect.bottom + 240 > window.innerHeight;
              setPopover({
                top: openUpwards ? undefined : rect.bottom + 6,
                bottom: openUpwards ? window.innerHeight - rect.top + 6 : undefined,
                left: Math.min(rect.left, window.innerWidth - 280),
              });
            }}
          >
            +{remaining} more
          </button>
        )}
      </div>

      {popover &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div className="user-actions-backdrop" onClick={() => setPopover(null)} />
            <div
              className="project-popover"
              role="dialog"
              aria-label="Assigned projects"
              style={{
                position: 'fixed',
                top: popover.top,
                bottom: popover.bottom,
                left: Math.max(12, popover.left),
              }}
            >
              <div className="project-popover__header">
                Assigned Projects ({projects.length})
              </div>
              <div className="project-popover__list">
                {projects.map((project) => (
                  <button
                    key={project.id}
                    type="button"
                    className="project-link-chip"
                    onClick={() => {
                      setPopover(null);
                      onSelectProject(project.id);
                    }}
                  >
                    {project.name}
                  </button>
                ))}
              </div>
            </div>
          </>,
          document.body
        )}
    </>
  );
}

export default ProjectChipsCell;
