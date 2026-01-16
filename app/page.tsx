import WebcamCapture from '@/components/WebcamCapture';

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-black">
      <main className="container mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-gray-900 dark:text-white mb-2">
            Sign Language Transcription
          </h1>
          <p className="text-gray-600 dark:text-gray-400">
            Real-time sign language recognition using your webcam
          </p>
        </div>

        <WebcamCapture />
      </main>
    </div>
  );
}
