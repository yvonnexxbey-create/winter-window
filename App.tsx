import React from 'react';
import { WinterWindow } from './components/WinterWindow';

const App: React.FC = () => {
  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black">
      <WinterWindow />
    </div>
  );
};

export default App;