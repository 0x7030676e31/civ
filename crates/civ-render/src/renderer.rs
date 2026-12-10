//! Draws a list of pictures into the scene and shows it. It knows nothing about the game.

use std::collections::BTreeMap;

use bytemuck::{Pod, Zeroable};
use eframe::wgpu;

use crate::camera::View;

const SCENE_FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Rgba8Unorm;

/// Names a picture held by the renderer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum TextureKey {
    /// A chunk of ground. The epoch changes with the seed and the season.
    Ground { epoch: u64, cx: i64, cy: i64 },
    /// The raised ground of a chunk, cut into slices that stand among the sprites.
    Rise { epoch: u64, cx: i64, cy: i64 },
    /// A square of painted roads and floors. The stamp changes with what lies on it.
    Paving { column: i64, row: i64, stamp: u64 },
    /// Every sprite, packed together.
    Atlas,
}

/// A rectangle of a picture, to be drawn with its top left corner on an art pixel. It can be mirrored, and
/// its rows can lean sideways by whole pixels, and nothing else.
#[derive(Debug, Clone, Copy)]
pub struct Quad {
    pub texture: TextureKey,
    /// The top left corner of the rectangle within the picture.
    pub source: (u32, u32),
    pub x: i64,
    pub y: i64,
    pub width: u32,
    pub height: u32,
    pub flip: bool,
    /// How many pixels the top row is moved to the right; rows below move less, the bottom hardly at all.
    pub lean: f32,
    /// What the picture's colours are multiplied by: [`PLAIN`] leaves them as they are.
    pub tint: [u8; 4],
    /// Draws the shape of the picture instead of the picture: a rim of the tint a pixel wide about it, and a
    /// faint wash of it over it.
    pub outline: bool,
}

/// The tint that changes nothing.
pub const PLAIN: [u8; 4] = [255; 4];

/// Fog and the shadows of clouds over the whole picture. They are drawn from noise laid on the world, so that
/// no piece of them repeats however far the view is drawn back.
#[derive(Debug, Default, Clone, Copy)]
pub struct Haze {
    /// How thick the fog is, and how dark the shadows of clouds are, each from 0 to 1.
    pub fog: f32,
    pub shade: f32,
    /// How far each has drifted, in art pixels.
    pub fog_drift: (f32, f32),
    pub shade_drift: (f32, f32),
}

/// How the finished picture is lit and shaken.
#[derive(Debug, Clone, Copy)]
pub struct Lamps<'a> {
    /// The light on everything, from the sky.
    pub ambient: [u8; 3],
    /// Pictures of light, each added where it lies in the colour of its tint, as strong as its alpha.
    pub glows: &'a [Quad],
    /// How badly chaos tears at the picture, from 0 to 1, and the seconds it goes by.
    pub chaos: f32,
    pub seconds: f32,
    pub haze: Haze,
}

impl Default for Lamps<'_> {
    /// Plain daylight.
    fn default() -> Self {
        Self {
            ambient: [255; 3],
            glows: &[],
            chaos: 0.0,
            seconds: 0.0,
            haze: Haze::default(),
        }
    }
}

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
struct Instance {
    at: [i32; 2],
    size: [u32; 2],
    source: [u32; 2],
    /// 1 mirrors the picture, 2 draws only its outline.
    flags: u32,
    lean: f32,
    tint: [u8; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
struct SceneUniform {
    size: [f32; 2],
    padding: [f32; 2],
}

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
struct CompositeUniform {
    shift: [i32; 2],
    origin: [i32; 2],
    zoom: f32,
    linearise: u32,
    chaos: f32,
    seconds: f32,
    view: [f32; 4],
    haze: [f32; 4],
    drift: [f32; 4],
}

struct Picture {
    bind: wgpu::BindGroup,
    last_used: u64,
}

struct Scene {
    view: wgpu::TextureView,
    light: wgpu::TextureView,
    size: (u32, u32),
    composite: wgpu::BindGroup,
}

pub struct Renderer {
    quads: wgpu::RenderPipeline,
    /// Like `quads`, but adding what it draws to what is there.
    lights: wgpu::RenderPipeline,
    composite: wgpu::RenderPipeline,
    scene_uniform: wgpu::Buffer,
    scene_bind: wgpu::BindGroup,
    composite_uniform: wgpu::Buffer,
    linearise: bool,
    instances: wgpu::Buffer,
    pictures: BTreeMap<TextureKey, Picture>,
    scene: Option<Scene>,
    frame: u64,
}

impl std::fmt::Debug for Renderer {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("Renderer")
            .field("pictures", &self.pictures.len())
            .finish_non_exhaustive()
    }
}

fn uniform_buffer(device: &wgpu::Device, size: usize) -> wgpu::Buffer {
    device.create_buffer(&wgpu::BufferDescriptor {
        label: Some("uniform"),
        size: size as u64,
        usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
        mapped_at_creation: false,
    })
}

fn instance_buffer(device: &wgpu::Device, count: usize) -> wgpu::Buffer {
    device.create_buffer(&wgpu::BufferDescriptor {
        label: Some("quads"),
        size: (count * size_of::<Instance>()) as u64,
        usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
        mapped_at_creation: false,
    })
}

fn pipeline(
    device: &wgpu::Device,
    source: &str,
    format: wgpu::TextureFormat,
    buffers: &[Option<wgpu::VertexBufferLayout>],
    (topology, blend): (wgpu::PrimitiveTopology, wgpu::BlendState),
    layout: Option<&wgpu::PipelineLayout>,
) -> wgpu::RenderPipeline {
    let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
        label: None,
        source: wgpu::ShaderSource::Wgsl(source.into()),
    });

    device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: None,
        layout,
        vertex: wgpu::VertexState {
            module: &module,
            entry_point: Some("vertex"),
            compilation_options: wgpu::PipelineCompilationOptions::default(),
            buffers,
        },
        primitive: wgpu::PrimitiveState {
            topology,
            ..wgpu::PrimitiveState::default()
        },
        depth_stencil: None,
        multisample: wgpu::MultisampleState::default(),
        fragment: Some(wgpu::FragmentState {
            module: &module,
            entry_point: Some("fragment"),
            compilation_options: wgpu::PipelineCompilationOptions::default(),
            targets: &[Some(wgpu::ColorTargetState {
                format,
                blend: Some(blend),
                write_mask: wgpu::ColorWrites::ALL,
            })],
        }),
        multiview_mask: None,
        cache: None,
    })
}

/// What the pipelines of quads are given: the size of the scene, and a picture.
fn quad_layouts(device: &wgpu::Device) -> (wgpu::BindGroupLayout, wgpu::BindGroupLayout) {
    let one = |label, visibility, ty| {
        device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some(label),
            entries: &[wgpu::BindGroupLayoutEntry {
                binding: 0,
                visibility,
                ty,
                count: None,
            }],
        })
    };

    (
        one(
            "scene",
            wgpu::ShaderStages::VERTEX,
            wgpu::BindingType::Buffer {
                ty: wgpu::BufferBindingType::Uniform,
                has_dynamic_offset: false,
                min_binding_size: None,
            },
        ),
        one(
            "picture",
            wgpu::ShaderStages::FRAGMENT,
            wgpu::BindingType::Texture {
                sample_type: wgpu::TextureSampleType::Float { filterable: true },
                view_dimension: wgpu::TextureViewDimension::D2,
                multisampled: false,
            },
        ),
    )
}

fn instance(quad: &Quad, view: &View) -> Instance {
    Instance {
        at: [(quad.x - view.left) as i32, (quad.y - view.top) as i32],
        size: [quad.width, quad.height],
        source: [quad.source.0, quad.source.1],
        flags: u32::from(quad.flip) | u32::from(quad.outline) << 1,
        lean: quad.lean,
        tint: quad.tint,
    }
}

impl Renderer {
    /// A renderer that shows its picture on targets of the given format.
    pub fn new(device: &wgpu::Device, target: wgpu::TextureFormat) -> Self {
        let attributes = wgpu::vertex_attr_array![
            0 => Sint32x2, 1 => Uint32x2, 2 => Uint32x2, 3 => Uint32, 4 => Float32, 5 => Unorm8x4
        ];
        let layout = wgpu::VertexBufferLayout {
            array_stride: size_of::<Instance>() as u64,
            step_mode: wgpu::VertexStepMode::Instance,
            attributes: &attributes,
        };
        let strip = wgpu::PrimitiveTopology::TriangleStrip;
        // The two that draw quads share their bind groups, so the layout of them is spelt out.
        let (scene_layout, picture_layout) = quad_layouts(device);
        let shared = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("quads"),
            bind_group_layouts: &[Some(&scene_layout), Some(&picture_layout)],
            immediate_size: 0,
        });
        let quads = pipeline(
            device,
            include_str!("shaders/quads.wgsl"),
            SCENE_FORMAT,
            &[Some(layout.clone())],
            (strip, wgpu::BlendState::ALPHA_BLENDING),
            Some(&shared),
        );
        let add = wgpu::BlendComponent {
            src_factor: wgpu::BlendFactor::SrcAlpha,
            dst_factor: wgpu::BlendFactor::One,
            operation: wgpu::BlendOperation::Add,
        };
        let lights = pipeline(
            device,
            include_str!("shaders/quads.wgsl"),
            SCENE_FORMAT,
            &[Some(layout)],
            (
                strip,
                wgpu::BlendState {
                    color: add,
                    alpha: add,
                },
            ),
            Some(&shared),
        );
        let composite = pipeline(
            device,
            include_str!("shaders/composite.wgsl"),
            target,
            &[],
            (
                wgpu::PrimitiveTopology::TriangleList,
                wgpu::BlendState::ALPHA_BLENDING,
            ),
            None,
        );
        let scene_uniform = uniform_buffer(device, size_of::<SceneUniform>());
        let scene_bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("scene"),
            layout: &quads.get_bind_group_layout(0),
            entries: &[wgpu::BindGroupEntry {
                binding: 0,
                resource: scene_uniform.as_entire_binding(),
            }],
        });

        Self {
            composite_uniform: uniform_buffer(device, size_of::<CompositeUniform>()),
            linearise: target.is_srgb(),
            instances: instance_buffer(device, 64),
            pictures: BTreeMap::new(),
            scene: None,
            frame: 0,
            quads,
            lights,
            composite,
            scene_uniform,
            scene_bind,
        }
    }

    pub fn has(&self, key: TextureKey) -> bool {
        self.pictures.contains_key(&key)
    }

    /// Takes a picture of `width` by `height`, four bytes a pixel.
    pub fn upload(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        key: TextureKey,
        (width, height): (u32, u32),
        rgba: &[u8],
    ) {
        let size = wgpu::Extent3d {
            width,
            height,
            depth_or_array_layers: 1,
        };
        let texture = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("picture"),
            size,
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: SCENE_FORMAT,
            usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::COPY_DST,
            view_formats: &[],
        });

        queue.write_texture(
            texture.as_image_copy(),
            rgba,
            wgpu::TexelCopyBufferLayout {
                offset: 0,
                bytes_per_row: Some(width * 4),
                rows_per_image: None,
            },
            size,
        );

        let bind = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("picture"),
            layout: &self.quads.get_bind_group_layout(1),
            entries: &[wgpu::BindGroupEntry {
                binding: 0,
                resource: wgpu::BindingResource::TextureView(
                    &texture.create_view(&wgpu::TextureViewDescriptor::default()),
                ),
            }],
        });

        self.pictures.insert(
            key,
            Picture {
                bind,
                last_used: self.frame,
            },
        );
    }

    /// Lets go of pictures, the longest unused first, until no more than `keep` are held.
    pub fn trim(&mut self, keep: usize) {
        while self.pictures.len() > keep {
            let oldest = self
                .pictures
                .iter()
                .min_by_key(|(_, picture)| picture.last_used)
                .map(|(&key, _)| key);
            let Some(key) = oldest else { return };

            self.pictures.remove(&key);
        }
    }

    fn scene_for(&mut self, device: &wgpu::Device, size: (u32, u32)) -> &Scene {
        if self.scene.as_ref().is_some_and(|scene| scene.size != size) {
            self.scene = None;
        }

        self.scene.get_or_insert_with(|| {
            let target = |label| {
                let texture = device.create_texture(&wgpu::TextureDescriptor {
                    label: Some(label),
                    size: wgpu::Extent3d {
                        width: size.0,
                        height: size.1,
                        depth_or_array_layers: 1,
                    },
                    mip_level_count: 1,
                    sample_count: 1,
                    dimension: wgpu::TextureDimension::D2,
                    format: SCENE_FORMAT,
                    usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING,
                    view_formats: &[],
                });

                texture.create_view(&wgpu::TextureViewDescriptor::default())
            };
            let (view, light) = (target("scene"), target("light"));
            let composite = device.create_bind_group(&wgpu::BindGroupDescriptor {
                label: Some("composite"),
                layout: &self.composite.get_bind_group_layout(0),
                entries: &[
                    wgpu::BindGroupEntry {
                        binding: 0,
                        resource: self.composite_uniform.as_entire_binding(),
                    },
                    wgpu::BindGroupEntry {
                        binding: 1,
                        resource: wgpu::BindingResource::TextureView(&view),
                    },
                    wgpu::BindGroupEntry {
                        binding: 2,
                        resource: wgpu::BindingResource::TextureView(&light),
                    },
                ],
            });

            Scene {
                view,
                light,
                size,
                composite,
            }
        })
    }

    /// Draws the pictures into the scene, back to front, and the light on them. `origin` is where the
    /// window's top left corner is on the target it will be shown on. Pictures that have not been
    /// uploaded are left out.
    pub fn draw(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        encoder: &mut wgpu::CommandEncoder,
        (view, origin): (&View, (i32, i32)),
        quads: &[Quad],
        lamps: &Lamps<'_>,
    ) {
        self.frame += 1;

        let uniform = SceneUniform {
            size: [view.scene.0 as f32, view.scene.1 as f32],
            padding: [0.0; 2],
        };
        let shown = CompositeUniform {
            shift: [view.shift.0 as i32, view.shift.1 as i32],
            origin: [origin.0, origin.1],
            zoom: view.zoom as f32,
            linearise: u32::from(self.linearise),
            chaos: lamps.chaos,
            seconds: lamps.seconds,
            view: [view.left as f32, view.top as f32, 0.0, 0.0],
            haze: [lamps.haze.fog, lamps.haze.shade, 0.0, 0.0],
            drift: [
                lamps.haze.fog_drift.0,
                lamps.haze.fog_drift.1,
                lamps.haze.shade_drift.0,
                lamps.haze.shade_drift.1,
            ],
        };

        queue.write_buffer(&self.scene_uniform, 0, bytemuck::bytes_of(&uniform));
        queue.write_buffer(&self.composite_uniform, 0, bytemuck::bytes_of(&shown));

        // The pictures and then the lights, in one buffer.
        let ready = |quad: &&Quad| self.pictures.contains_key(&quad.texture);
        let held: Vec<&Quad> = quads.iter().filter(ready).collect();
        let glows: Vec<&Quad> = lamps.glows.iter().filter(ready).collect();
        let instances: Vec<Instance> = held
            .iter()
            .chain(&glows)
            .map(|quad| instance(quad, view))
            .collect();
        let bytes = bytemuck::cast_slice(&instances);

        if bytes.len() as u64 > self.instances.size() {
            self.instances = instance_buffer(device, instances.len().next_power_of_two());
        }

        queue.write_buffer(&self.instances, 0, bytes);

        for quad in held.iter().chain(&glows) {
            if let Some(picture) = self.pictures.get_mut(&quad.texture) {
                picture.last_used = self.frame;
            }
        }

        let scene = self.scene_for(device, view.scene);
        let (target, light) = (scene.view.clone(), scene.light.clone());
        let [red, green, blue] = lamps.ambient.map(|part| f64::from(part) / 255.0);
        let ambient = wgpu::Color {
            r: red,
            g: green,
            b: blue,
            a: 1.0,
        };

        self.fill(encoder, (&target, wgpu::Color::BLACK), &self.quads, &held, 0);
        self.fill(
            encoder,
            (&light, ambient),
            &self.lights,
            &glows,
            held.len() as u32,
        );
    }

    /// One pass of quads onto a target cleared to a colour. `first` is where they begin in the buffer.
    fn fill(
        &self,
        encoder: &mut wgpu::CommandEncoder,
        (target, clear): (&wgpu::TextureView, wgpu::Color),
        pipeline: &wgpu::RenderPipeline,
        quads: &[&Quad],
        mut first: u32,
    ) {
        let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
            label: Some("scene"),
            color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                view: target,
                depth_slice: None,
                resolve_target: None,
                ops: wgpu::Operations {
                    load: wgpu::LoadOp::Clear(clear),
                    store: wgpu::StoreOp::Store,
                },
            })],
            depth_stencil_attachment: None,
            timestamp_writes: None,
            occlusion_query_set: None,
            multiview_mask: None,
        });

        pass.set_pipeline(pipeline);
        pass.set_bind_group(0, &self.scene_bind, &[]);
        pass.set_vertex_buffer(0, self.instances.slice(..));

        // Neighbours that share a picture go to the card in one call.
        for run in quads.chunk_by(|one, next| one.texture == next.texture) {
            let end = first + run.len() as u32;

            pass.set_bind_group(1, &self.pictures[&run[0].texture].bind, &[]);
            pass.draw(0..4, first..end);
            first = end;
        }
    }

    /// Shows the scene, enlarged, in the pass given.
    pub fn show(&self, pass: &mut wgpu::RenderPass<'_>) {
        let Some(scene) = &self.scene else { return };

        pass.set_pipeline(&self.composite);
        pass.set_bind_group(0, &scene.composite, &[]);
        pass.draw(0..3, 0..1);
    }
}
