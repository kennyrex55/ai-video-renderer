import { Composition, Sequence, Audio, useCurrentFrame } from "remotion";

export const SlideVideo = ({ slides, audioUrl, subtitles }) => {
  const frame = useCurrentFrame();
  let acc = 0;
  const activeSlide = slides.find(s => {
    const prev = acc; acc += s.durationInFrames;
    return frame >= prev && frame < acc;
  });
  const activeSub = subtitles?.find(s => frame >= s.start && frame <= s.end);

  return (
    <div style={{ width: 1280, height: 720, background: "#000", position: "relative" }}>
      {activeSlide && (
        <img 
          src={activeSlide.url} 
          crossOrigin="anonymous" 
          style={{ width: "100%", height: "100%", objectFit: "contain" }} 
        />
      )}
      <Audio src={audioUrl} />
      {activeSub && (
        <div style={{ 
          position: "absolute", bottom: 40, left: "50%", transform: "translateX(-50%)", 
          background: "rgba(0,0,0,0.85)", color: "#fff", padding: "12px 24px", 
          borderRadius: 8, fontSize: 32, maxWidth: "90%", textAlign: "center", fontFamily: "system-ui" 
        }}>
          {activeSub.text}
        </div>
      )}
    </div>
  );
};

export const Root = () => (
  <Composition id="SlideVideo" component={SlideVideo} fps={30} width={1280} height={720} />
);
