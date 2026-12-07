import React, { useState, useEffect } from 'react';

interface SafetyGuidelinesProps {
  isOpen: boolean;
  onClose: () => void;
  onAccept: () => void;
}

const SafetyGuidelines: React.FC<SafetyGuidelinesProps> = ({
  isOpen,
  onClose,
  onAccept
}) => {
  const [hasChecked, setHasChecked] = useState(false);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  const handleAccept = () => {
    localStorage.setItem('meetopia_safety_accepted', 'true');
    onAccept();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center">
      <div className="bg-[#14141F] dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold text-white/90 dark:text-white">
              Chat Safety Guidelines
            </h2>
            <button
              onClick={onClose}
              className="text-white/60 hover:text-white dark:text-white/45 dark:hover:text-gray-200"
              aria-label="Close"
            >
              ✕
            </button>
          </div>

          <div className="mb-6">
            <div className="bg-violet-500/15 p-3 rounded-lg mb-4">
              <p className="text-violet-200 text-sm font-medium">
                Your safety is our priority. Please review these guidelines before chatting.
              </p>
            </div>

            <ul className="space-y-3 text-white/70 dark:text-gray-300">
              <li className="flex items-start">
                <span className="mr-2 text-green-500">✓</span>
                <span>Keep personal information private (name, address, phone, etc.)</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2 text-green-500">✓</span>
                <span>Be respectful and kind to other users</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2 text-green-500">✓</span>
                <span>Report inappropriate behavior using the report button</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2 text-green-500">✓</span>
                <span>Press ESC or select "Back to Base" to leave a Vibe Room at any time</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2 text-red-500">✗</span>
                <span>Do not engage in or encourage harmful or illegal activities</span>
              </li>
              <li className="flex items-start">
                <span className="mr-2 text-red-500">✗</span>
                <span>Do not share or request inappropriate content</span>
              </li>
            </ul>
          </div>

          <div className="mb-6">
            <label className="flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={hasChecked}
                onChange={() => setHasChecked(!hasChecked)}
                className="w-4 h-4 text-violet-300 rounded border-white/15 focus:ring-violet-400"
              />
              <span className="ml-2 text-sm text-white/70 dark:text-gray-300">
                I have read and agree to follow these guidelines
              </span>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleAccept}
              disabled={!hasChecked}
              className="px-4 py-2 bg-violet-500 hover:bg-violet-400 disabled:bg-gray-400 text-white rounded-lg transition-colors"
            >
              Continue to Chat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SafetyGuidelines; 